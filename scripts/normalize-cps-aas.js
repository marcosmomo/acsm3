const fs = require('fs');
const path = require('path');

const rootDir = process.cwd();
const defsDir = path.join(rootDir, 'cps-defs');

const SOURCE_FILES = [
  'cps3-roboSoldagem.json',
  'cps8-visaoSistema.json',
  'cps9-bufferAvancado.json',
];

const LOCAL_ACSM_ID = 'acsm3';
const LOCAL_ACSM_CODE = 'ACSM-3';
const LOCAL_BASE_URL = 'http://localhost:3000';

const property = (idShort, value, valueType = 'xs:string') => ({
  idShort,
  valueType,
  value: value ?? '',
  modelType: 'Property',
});

const fileElement = (idShort, value, contentType = 'application/pdf') => ({
  idShort,
  value: value ?? '',
  contentType,
  modelType: 'File',
});

const collection = (idShort, value) => ({
  idShort,
  value,
  modelType: 'SubmodelElementCollection',
});

const submodel = (cpsId, idShort, elements) => ({
  idShort,
  id: `urn:acsm3:${cpsId}:submodel:${idShort}`,
  kind: 'Instance',
  submodelElements: elements,
  modelType: 'Submodel',
});

const normalizeCpsId = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(cps)0+/, '$1');

const getSpecificAssetValue = (aas, name) =>
  aas?.assetInformation?.specificAssetIds?.find(
    (entry) => String(entry?.name || '').toLowerCase() === String(name || '').toLowerCase()
  )?.value ?? null;

const getSubmodel = (parsed, idShort) =>
  (parsed?.submodels || []).find((entry) => entry?.idShort === idShort) || null;

const getPropertyValue = (elements, idShort) =>
  (elements || []).find((entry) => entry?.idShort === idShort)?.value ?? null;

const baseOperationals = {
  cps3: {
    currentTemperature: '0',
    currentRPM: '',
    currentTorque: '',
    pieceCounter: '',
    cycleTimeMs: '',
  },
  cps8: {
    currentTemperature: '0',
    currentRPM: '',
    currentTorque: '',
    pieceCounter: '',
    cycleTimeMs: '',
  },
  cps9: {
    currentTemperature: '0',
    currentRPM: '',
    currentTorque: '',
    pieceCounter: '0',
    cycleTimeMs: '',
  },
};

const deriveOperationalValues = (cpsId, sensors) => {
  const defaults = baseOperationals[cpsId] || baseOperationals.cps3;
  const sensorValue = (idShort) => sensors?.find((entry) => entry?.idShort === idShort)?.value;

  return {
    currentTemperature:
      sensorValue('Temperatura_Matriz') ??
      sensorValue('MotorTemperature') ??
      defaults.currentTemperature,
    currentRPM: defaults.currentRPM,
    currentTorque: defaults.currentTorque,
    pieceCounter: sensorValue('PartCount_Total') ?? defaults.pieceCounter,
    cycleTimeMs: defaults.cycleTimeMs,
  };
};

const mapStatusToOperationalState = (status) => {
  const normalized = String(status || '').trim().toLowerCase();
  if (!normalized) return 'Stopped';
  if (['running', 'rodando', 'active', 'ativo'].includes(normalized)) return 'Running';
  if (normalized.includes('manut')) return 'Maintenance';
  if (normalized.includes('falha') || normalized.includes('erro')) return 'Failure';
  return 'Stopped';
};

const buildFunctions = (cpsId, originalFunctions) =>
  submodel(
    cpsId,
    'Functions',
    (originalFunctions?.submodelElements || []).map((entry) => {
      const props = Array.isArray(entry?.value) ? entry.value.filter(Boolean) : [];
      const names = new Set(props.map((item) => item?.idShort));
      const next = [...props];

      if (!names.has('CommandTopic')) {
        next.push(property('CommandTopic', `${cpsId}/cmd`));
      }
      if (!names.has('StateTopic')) {
        next.push(property('StateTopic', `${cpsId}/feat/${entry.idShort}/$state`));
      }

      return collection(entry.idShort, next);
    })
  );

for (const file of SOURCE_FILES) {
  const fullPath = path.join(defsDir, file);
  const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const aas = parsed.assetAdministrationShells?.[0];
  const technical = getSubmodel(parsed, 'TechnicalData');
  const sensors = getSubmodel(parsed, 'Sensors');
  const functions = getSubmodel(parsed, 'Functions');
  const datasheet = getSubmodel(parsed, 'Datasheet');

  if (!aas || !technical || !sensors || !functions) {
    throw new Error(`Estrutura base ausente em ${file}.`);
  }

  const cpsIdRaw =
    getSpecificAssetValue(aas, 'cpsId') || getPropertyValue(technical.submodelElements, 'CpsId');
  const cpsId = normalizeCpsId(cpsIdRaw);
  const assetName = getPropertyValue(technical.submodelElements, 'Name') || aas.idShort || cpsId;
  const assetType = getSpecificAssetValue(aas, 'assetType') || assetName;
  const description =
    getSpecificAssetValue(aas, 'description') ||
    getPropertyValue(technical.submodelElements, 'Description') ||
    '';
  const baseTopic = getPropertyValue(technical.submodelElements, 'MqttBaseTopic') || cpsId;
  const status = getPropertyValue(technical.submodelElements, 'Status') || 'Stopped';
  const operations = getPropertyValue(technical.submodelElements, 'Operations') || '';
  const mqttHost = getPropertyValue(technical.submodelElements, 'MqttServer') || 'broker.hivemq.com';
  const mqttPort = getPropertyValue(technical.submodelElements, 'MqttPort') || '1883';
  const mqttClient = getPropertyValue(technical.submodelElements, 'MqttClient') || 'Unknown';
  const globalAssetId = aas.assetInformation?.globalAssetId || `Asset-Global-ID-${cpsId.toUpperCase()}`;
  const manufacturer = getSpecificAssetValue(aas, 'manufacturer') || 'Unknown Manufacturer';
  const serialNumber = getSpecificAssetValue(aas, 'serialNumber') || globalAssetId;
  const dashboardUrl = `${LOCAL_BASE_URL}/analytics?cpsId=${cpsId}`;
  const restBase = `${LOCAL_BASE_URL}/api/acsm3/cps/${cpsId}`;
  const operational = deriveOperationalValues(cpsId, sensors.submodelElements);
  const operationalState = mapStatusToOperationalState(status);
  const datasheetPath = getPropertyValue(datasheet?.submodelElements, 'ProductDatasheetPdf') || '';

  const normalized = {
    assetAdministrationShells: [
      {
        idShort: assetName,
        id: aas.id,
        assetInformation: {
          assetKind: aas.assetInformation?.assetKind || 'Instance',
          globalAssetId,
          specificAssetIds: [
            { name: 'cpsId', value: cpsId.toUpperCase() },
            { name: 'assetName', value: assetName },
            { name: 'assetType', value: assetType },
            { name: 'description', value: description },
            { name: 'baseTopic', value: baseTopic },
            { name: 'manufacturer', value: manufacturer },
            { name: 'serialNumber', value: serialNumber },
          ],
          defaultThumbnail: aas.assetInformation?.defaultThumbnail || null,
        },
        submodels: [
          'DigitalNameplate',
          'TechnicalData',
          'OperationalData',
          'StatusAndHealth',
          'Documents',
          'AssetInterfacesDescription',
          'LifecycleIntegration',
          'ACSMIntegration',
          'OEE',
          'Learning',
          'Functions',
          'Sensors',
        ].map((idShort) => ({
          type: 'ModelReference',
          keys: [{ type: 'Submodel', value: `urn:acsm3:${cpsId}:submodel:${idShort}` }],
        })),
        modelType: 'AssetAdministrationShell',
      },
    ],
    submodels: [
      submodel(cpsId, 'DigitalNameplate', [
        property('CPSId', cpsId.toUpperCase()),
        property('ManufacturerName', manufacturer),
        property('ManufacturerProductDesignation', assetName),
        property('SerialNumber', serialNumber),
        property('AssetDesignation', assetName),
        property('AssetDescription', description),
      ]),
      submodel(cpsId, 'TechnicalData', [
        property('CpsId', cpsId.toUpperCase()),
        property('Name', assetName),
        property('Description', description),
        property('ConveyorType', assetType),
        property('AssetType', assetType),
        property('LegacyStatus', status),
        property('Operations', operations),
        property('MqttServer', mqttHost),
        property('MqttPort', mqttPort, 'xs:integer'),
        property('MqttClient', mqttClient),
        property('MqttBaseTopic', baseTopic),
      ]),
      submodel(cpsId, 'OperationalData', [
        property('OperationMode', 'play'),
        property('CurrentTemperature', operational.currentTemperature, 'xs:decimal'),
        property('CurrentRPM', operational.currentRPM, 'xs:decimal'),
        property('CurrentTorque', operational.currentTorque, 'xs:decimal'),
        property('PieceCounter', operational.pieceCounter, 'xs:integer'),
        property('CycleTimeMs', operational.cycleTimeMs, 'xs:integer'),
      ]),
      submodel(cpsId, 'StatusAndHealth', [
        property('OperationalState', operationalState),
        property('Availability', 'Available'),
        property('HealthState', 'Good'),
        property('LastHeartbeat', ''),
        property('LegacyStatus', status),
      ]),
      submodel(cpsId, 'Documents', [
        fileElement('DatasheetPDF', datasheetPath),
        fileElement('ScientificReportPDF', ''),
        property('DashboardURL', dashboardUrl),
      ]),
      submodel(cpsId, 'AssetInterfacesDescription', [
        property('BaseTopic', baseTopic),
        property('BrokerHost', mqttHost),
        property('BrokerPort', mqttPort, 'xs:integer'),
        collection('WebSocketInterfaces', [
          property('MQTTWS', 'ws://broker.hivemq.com:8000/mqtt'),
          property('MQTTWSS', 'wss://broker.hivemq.com:8884/mqtt'),
        ]),
        collection('RESTEndpoints', [
          property('DescriptionEndpoint', `${restBase}/description`),
          property('SummaryEndpoint', `${restBase}/summary`),
          property('IndicatorsEndpoint', `${restBase}/indicators`),
          property('HistoryEndpoint', `${restBase}/history`),
          property('HealthEndpoint', `${restBase}/health`),
        ]),
        collection('MQTTTopics', [
          property('CommandTopic', `${baseTopic}/cmd`),
          property('StatusTopic', `${baseTopic}/status`),
          property('DataTopic', `${baseTopic}/data`),
          property('OEETopic', `${baseTopic}/oee`),
          property('HealthTopic', `${baseTopic}/health`),
        ]),
      ]),
      submodel(cpsId, 'LifecycleIntegration', [
        property('CurrentPhase', 'plug'),
        property('SupportedPhases', 'plug|play|observe|optimize|federate'),
        property('BaseTopic', baseTopic),
        property('LifecycleReady', 'true'),
      ]),
      submodel(cpsId, 'ACSMIntegration', [
        property('ACSMId', LOCAL_ACSM_ID),
        property('ACSMCode', LOCAL_ACSM_CODE),
        property('ManagedByACSM', 'true'),
        property('DashboardURL', dashboardUrl),
        property('OEEPublishTopic', `${LOCAL_ACSM_ID}/${cpsId}/oee`),
        property('LearningPublishTopic', `${LOCAL_ACSM_ID}/${cpsId}/learning`),
        property('FederationOEEPublishTopic', `acsm/${cpsId}/oee`),
        property('FederationLearningPublishTopic', `acsm/${cpsId}/learning`),
        property('FederationReady', 'true'),
      ]),
      submodel(cpsId, 'OEE', [
        property('Availability', ''),
        property('Performance', ''),
        property('Quality', ''),
        property('OEEValue', ''),
        property('PublishTopic', `${baseTopic}/oee`),
        property('ACSMPublishTopic', `${LOCAL_ACSM_ID}/${cpsId}/oee`),
      ]),
      submodel(cpsId, 'Learning', [
        property('LearningState', 'not_started'),
        property('LearningPattern', 'unknown'),
        property('Confidence', '0', 'xs:decimal'),
        property('PublishTopic', `${LOCAL_ACSM_ID}/${cpsId}/learning`),
        property('FederationPublishTopic', `acsm/${cpsId}/learning`),
      ]),
      buildFunctions(cpsId, functions),
      submodel(cpsId, 'Sensors', sensors.submodelElements || []),
    ],
  };

  const outFile = path.join(defsDir, `${cpsId}.json`);
  fs.writeFileSync(outFile, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
}

console.log('Arquivos normalizados gerados com sucesso.');
