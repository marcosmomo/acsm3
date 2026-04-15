const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const workspaceRoot = process.cwd();
const projectRoot = workspaceRoot;
const repoRoot = path.resolve(projectRoot, "..");

const sourceFlowPath = path.join(repoRoot, "node-red", "cps7-flow.json");
const outputDir = path.join(projectRoot, "node-red");
const generatedDir = path.join(outputDir, "generated");
const functionsDir = path.join(generatedDir, "functions");
const reportPath = path.join(generatedDir, "cps-flow-replication-report.md");

const TARGETS = [
  {
    aasPath: path.join(projectRoot, "cps-defs", "cps3.json"),
    numericId: 3,
    defaults: {
      noDataMaintenanceMs: 3000,
      noDataAwaitingMs: 10000,
      idealCycleTimeMs: 4500,
      ambientTemp: 26,
      workingTemp: 72,
      warningTemp: 80,
      criticalTemp: 95,
      rpmNominal: 820,
      rpmJitter: 60,
      torqueBase: 48,
      torqueJitter: 6,
      pieceIncrementMs: 4500,
      profile: "forge",
    },
    sensorAliases: {
      Carga_Cilindro: ["Carga_Cilindro", "carga_cilindro", "load", "force", "cylinder_load"],
      Temperatura_Matriz: ["Temperatura_Matriz", "temperatura_matriz", "temperature", "temp"],
      Vibracao_Estrutural: ["Vibracao_Estrutural", "vibracao_estrutural", "vibration"],
      "Deslocamento_Punção": ["Deslocamento_Punção", "Deslocamento_Puncao", "deslocamento_puncao", "position", "stroke"],
      Pressao_Hidraulica: ["Pressao_Hidraulica", "pressao_hidraulica", "pressure", "hydraulic_pressure"],
    },
  },
  {
    aasPath: path.join(projectRoot, "cps-defs", "cps8.json"),
    numericId: 8,
    defaults: {
      noDataMaintenanceMs: 3000,
      noDataAwaitingMs: 10000,
      idealCycleTimeMs: 3500,
      ambientTemp: 24,
      workingTemp: 46,
      warningTemp: 65,
      criticalTemp: 80,
      rpmNominal: 1180,
      rpmJitter: 80,
      torqueBase: 18,
      torqueJitter: 3,
      pieceIncrementMs: 3500,
      profile: "elevator",
    },
    sensorAliases: {
      NominalVoltage_24V: ["NominalVoltage_24V", "nominal_voltage_24v", "voltage", "24v"],
      Position_Level: ["Position_Level", "position_level", "level", "current_level"],
      DoorClosed_Sensor: ["DoorClosed_Sensor", "doorclosed_sensor", "door_closed", "door"],
      Load_Present: ["Load_Present", "load_present", "load", "presence"],
      MotorTemperature: ["MotorTemperature", "motor_temperature", "temperature", "temp"],
      EmergencyStop: ["EmergencyStop", "emergency_stop", "estop"],
    },
  },
  {
    aasPath: path.join(projectRoot, "cps-defs", "cps9.json"),
    numericId: 9,
    defaults: {
      noDataMaintenanceMs: 3000,
      noDataAwaitingMs: 10000,
      idealCycleTimeMs: 3000,
      ambientTemp: 24,
      workingTemp: 42,
      warningTemp: 62,
      criticalTemp: 82,
      rpmNominal: 1450,
      rpmJitter: 90,
      torqueBase: 11,
      torqueJitter: 2,
      pieceIncrementMs: 3000,
      profile: "sorting",
    },
    sensorAliases: {
      NominalVoltage_24V: ["NominalVoltage_24V", "nominal_voltage_24v", "voltage", "24v"],
      PartCount_Total: ["PartCount_Total", "partcount_total", "part_count", "counter"],
      EntrySensor_Photo: ["EntrySensor_Photo", "entrysensor_photo", "entry", "entry_sensor"],
      LeftChute_Photo: ["LeftChute_Photo", "leftchute_photo", "left", "left_chute"],
      RightChute_Photo: ["RightChute_Photo", "rightchute_photo", "right", "right_chute"],
      MotorTemperature: ["MotorTemperature", "motor_temperature", "temperature", "temp"],
    },
  },
];

const SOURCE_IDS = {
  tab: "9db5d8870a2b58da",
  groupAnalytics: "f85ba3c373458c0a",
  publishLearning: "dd649bf34498de8c",
  buildPayload: "abc0b749314a3a20",
  defineLearningTopic: "29e17f7dded4ffeb",
  initState: "e9702fe5b58e84bf",
  simulatePlant: "47586aec8f78d153",
  simulateReplacement: "d43514986a962a64",
  immediatePlayData: "9556b1debc368e8f",
  lifecycle: "63771aeb0b4c7cd4",
  featureState: "378de90e914f3299",
  health: "7e54d3559e607a56",
  globalState: "dd15d999a4fe2680",
  oee: "7c460e9e7ffe8735",
  sensorData: "b245a0752675a4c3",
  operationalData: "769489a89a2422d1",
  telemetry: "ab1e5192ada36ccd",
  apiDescription: "c20bf17bc9961823",
  apiSummary: "af2cd93fe5b98e87",
  apiIndicators: "a5d2c4f71396661b",
  apiHistory: "47bac04a8d9fe7d2",
  apiHealth: "ee498fe3afea1179",
  apiStatus: "9f289e7484d1794c",
  apiData: "d487b898f72d019a",
  apiOee: "eb857bda6bce412f",
  apiInterfaces: "d37607b6c2ad2afe",
  apiLifecycle: "d161e03e17c3363b",
  apiAcsm: "f02a8acab7585145",
  apiPing: "97684b2a90b25d86",
  apiCommand: "f4cc0ec1df98f1f9",
  normalizeEvent: "48e163ffb91a57ef",
  timeseries: "8b6d63beed400849",
  learning: "94dcbc4464730ff3",
  reasoning: "057e4e834eee5147",
};

const SOURCE_STRINGS = {
  baseTopic: "cps7",
  cpsId: "CPS-007",
  compactCpsId: "CPS7",
  cpsName: "Transportband_50464",
};

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function writeText(filePath, value) {
  fs.writeFileSync(filePath, value, "utf8");
}

function newId() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

function safeName(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function submodelElementsToObject(elements) {
  const result = {};
  for (const el of elements || []) {
    if (el.modelType === "SubmodelElementCollection") {
      result[el.idShort] = submodelElementsToObject(el.value || []);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(el, "value")) {
      result[el.idShort] = el.value;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(el, "path")) {
      result[el.idShort] = el.path;
      continue;
    }
    result[el.idShort] = null;
  }
  return result;
}

function getSpecificAssetId(aasShell, name) {
  const found = (aasShell.assetInformation?.specificAssetIds || []).find((entry) => entry.name === name);
  return found ? found.value : null;
}

function parseAasConfig(target) {
  const aasDoc = readJson(target.aasPath);
  const shell = aasDoc.assetAdministrationShells[0];
  const submodels = {};
  for (const submodel of aasDoc.submodels || []) {
    submodels[submodel.idShort] = submodelElementsToObject(submodel.submodelElements || []);
  }

  const cpsId = getSpecificAssetId(shell, "cpsId") || submodels.DigitalNameplate?.CPSId;
  const baseTopic = (getSpecificAssetId(shell, "baseTopic") || submodels.AssetInterfacesDescription?.BaseTopic || cpsId || "")
    .toString()
    .toLowerCase();
  const cpsName = getSpecificAssetId(shell, "assetName") || shell.idShort;
  const formalCpsId = `CPS-${String(target.numericId).padStart(3, "0")}`;

  const functions = (aasDoc.submodels || [])
    .find((item) => item.idShort === "Functions")
    ?.submodelElements?.map((entry) => {
      const value = submodelElementsToObject(entry.value || []);
      const stateTopicTemplate = value.StateTopic || `${baseTopic}/feat/${entry.idShort}/$state`;
      return {
        idShort: entry.idShort,
        name: value.Name || entry.idShort,
        description: value.Description || "",
        allowedStatuses: (value.AllowedStatuses || "")
          .split("|")
          .map((part) => part.trim())
          .filter(Boolean),
        commandTopic: value.CommandTopic || `${baseTopic}/cmd`,
        stateTopicTemplate,
        stateTopicResolved: stateTopicTemplate.replace("$state", "state"),
      };
    }) || [];

  const sensors = (aasDoc.submodels || [])
    .find((item) => item.idShort === "Sensors")
    ?.submodelElements?.map((entry) => ({
      idShort: entry.idShort,
      defaultValue: entry.value ?? null,
    })) || [];

  const endpoints = {
    root: `/${baseTopic}`,
    description: `/api/${baseTopic}/description`,
    summary: `/api/${baseTopic}/summary`,
    indicators: `/api/${baseTopic}/indicators`,
    history: `/api/${baseTopic}/history`,
    historySummary: `/api/${baseTopic}/history/summary`,
    health: `/api/${baseTopic}/health`,
    status: `/api/${baseTopic}/status`,
    data: `/api/${baseTopic}/data`,
    oee: `/api/${baseTopic}/oee`,
    interfaces: `/api/${baseTopic}/interfaces`,
    lifecycle: `/api/${baseTopic}/lifecycle`,
    acsm: `/api/${baseTopic}/acsm`,
    ping: `/api/${baseTopic}/ping`,
    command: `/api/${baseTopic}/cmd`,
    logExport: `/api/${baseTopic}/log/export`,
    logJson: `/api/${baseTopic}/log/json`,
    scientificReport: `/api/${baseTopic}/report/scientific`,
    scientificPdf: `/api/${baseTopic}/report/scientific/pdf`,
    datasheetPdf: `/api/${baseTopic}/datasheet/pdf`,
    datasheetImg: `/api/${baseTopic}/datasheet/img`,
  };

  const mqttContract = {
    command: `${baseTopic}/cmd`,
    status: `${baseTopic}/status`,
    ack: `${baseTopic}/ack`,
    health: `${baseTopic}/health`,
    data: `${baseTopic}/data`,
    oee: `${baseTopic}/oee`,
    alarm: `${baseTopic}/alarm`,
    acsmOee: `acsm3/${baseTopic}/oee`,
    acsmLearning: `acsm3/${baseTopic}/learning`,
    federationOee: `acsm/${baseTopic}/oee`,
    federationLearning: `acsm/${baseTopic}/learning`,
  };

  const model = {
    shell: {
      cpsId,
      formalCpsId,
      assetName: cpsName,
      id: shell.id,
      idShort: shell.idShort,
      description: getSpecificAssetId(shell, "description") || submodels.DigitalNameplate?.AssetDescription || "",
      manufacturer: getSpecificAssetId(shell, "manufacturer") || submodels.DigitalNameplate?.ManufacturerName || "",
      assetType: getSpecificAssetId(shell, "assetType") || cpsName,
      serialNumber: getSpecificAssetId(shell, "serialNumber") || "",
      globalAssetId: shell.assetInformation?.globalAssetId || "",
    },
    documents: {
      DatasheetPDF: submodels.Documents?.DatasheetPDF || "",
      ScientificReportPDF: submodels.Documents?.ScientificReportPDF || "",
      DashboardURL: submodels.Documents?.DashboardURL || "",
    },
    publicUrls: {
      thumbnailUrl: shell.assetInformation?.defaultThumbnail?.path || "",
      pdfUrl: endpoints.datasheetPdf,
      scientificReportUrl: endpoints.scientificReport,
      dashboardUrl: submodels.Documents?.DashboardURL || "",
    },
    technicalData: submodels.TechnicalData || {},
    operationalData: submodels.OperationalData || {},
    statusAndHealth: submodels.StatusAndHealth || {},
    lifecycleIntegration: {
      ...(submodels.LifecycleIntegration || {}),
      BaseTopic: baseTopic,
    },
    acsmIntegration: {
      ...(submodels.ACSMIntegration || {}),
      OEEPublishTopic: mqttContract.acsmOee,
      LearningPublishTopic: mqttContract.acsmLearning,
      FederationOEEPublishTopic: mqttContract.federationOee,
      FederationLearningPublishTopic: mqttContract.federationLearning,
      DashboardURL: submodels.Documents?.DashboardURL || "",
    },
    oee: {
      ...(submodels.OEE || {}),
      PublishTopic: mqttContract.oee,
      ACSMPublishTopic: mqttContract.acsmOee,
    },
    learning: {
      ...(submodels.Learning || {}),
      PublishTopic: mqttContract.acsmLearning,
      FederationPublishTopic: mqttContract.federationLearning,
    },
    assetInterfaces: {
      PrimaryProtocol: "MQTT",
      BrokerHost: submodels.AssetInterfacesDescription?.BrokerHost || "broker.hivemq.com",
      BrokerPort: Number(submodels.AssetInterfacesDescription?.BrokerPort || 1883),
      BrokerWebSocketPort: 8000,
      BrokerSecureWebSocketPort: 8884,
      QoSDefault: 1,
      RetainDefault: "false",
      PayloadFormat: "JSON",
      BaseTopic: baseTopic,
      interfaces: {
        command: { topic: mqttContract.command },
        status: { topic: mqttContract.status },
        ack: { topic: mqttContract.ack },
        health: { topic: mqttContract.health },
        data: { topic: mqttContract.data },
        oee: { topic: mqttContract.oee },
        alarm: { topic: mqttContract.alarm },
      },
      restEndpoints: endpoints,
      webSocketInterfaces: submodels.AssetInterfacesDescription?.WebSocketInterfaces || {},
    },
    functions,
    sensors,
    topicContract: mqttContract,
    endpoints,
    defaults: target.defaults,
    sensorAliases: target.sensorAliases,
  };

  return {
    sourcePath: target.aasPath,
    numericId: target.numericId,
    cpsId,
    formalCpsId,
    cpsName,
    baseTopic,
    description: model.shell.description,
    functions,
    sensors,
    endpoints,
    topicContract: mqttContract,
    defaults: target.defaults,
    model,
  };
}

function createReplacer(cfg) {
  const replacements = [
    [SOURCE_STRINGS.cpsId, cfg.formalCpsId],
    [SOURCE_STRINGS.compactCpsId, cfg.cpsId],
    [SOURCE_STRINGS.baseTopic, cfg.baseTopic],
    [SOURCE_STRINGS.cpsName, cfg.cpsName],
    ["aas_cps7_", `aas_${cfg.baseTopic}_`],
    ["cps7_", `${cfg.baseTopic}_`],
    ["broker_hivemq_cps7_persist", `broker_hivemq_${cfg.baseTopic}_persist`],
  ];

  return function replaceValue(value) {
    if (typeof value !== "string") {
      return value;
    }
    let next = value;
    for (const [from, to] of replacements) {
      next = next.split(from).join(to);
    }
    return next;
  };
}

function deepReplaceStrings(input, replaceValue) {
  if (Array.isArray(input)) {
    return input.map((item) => deepReplaceStrings(item, replaceValue));
  }
  if (!input || typeof input !== "object") {
    return replaceValue(input);
  }
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    const nextKey = replaceValue(key);
    result[nextKey] = deepReplaceStrings(value, replaceValue);
  }
  return result;
}

function configLiteral(cfg) {
  return JSON.stringify(
    {
      cpsId: cfg.cpsId,
      formalCpsId: cfg.formalCpsId,
      cpsName: cfg.cpsName,
      baseTopic: cfg.baseTopic,
      topicContract: cfg.topicContract,
      endpoints: cfg.endpoints,
      functions: cfg.functions,
      sensors: cfg.sensors,
      defaults: cfg.defaults,
      sensorAliases: cfg.model.sensorAliases,
    },
    null,
    2
  );
}

function modelLiteral(cfg) {
  return JSON.stringify(cfg.model, null, 2);
}

function buildInitStateCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const MODEL = ${modelLiteral(cfg)};

flow.set("playEnabled", false);
flow.set("autoReturnAfterMaintenance", false);
flow.set("maintenanceInProgress", false);
flow.set("lastLifecycleReason", "startup");
flow.set("aas_${cfg.baseTopic}_model", MODEL);

const live = {
  status: {
    state: "stopped",
    playEnabled: false,
    healthScore: 50,
    healthLabel: "unknown",
    ts: Date.now(),
  },
  feature: {
    feature: CFG.functions[0]?.idShort || "runtime_feature",
    status: "maintenance",
    functions: CFG.functions.map((fn) => ({
      feature: fn.idShort,
      status: "maintenance",
      topic: fn.stateTopicTemplate,
    })),
  },
  health: {
    healthScore: 50,
    healthLabel: "unknown",
    lastHeartbeat: new Date().toISOString(),
  },
  oee: {
    availability: 0,
    performance: 0,
    quality: 1,
    oee: 0,
  },
  operationalData: {
    OperationMode: "stop",
    CurrentTemperature: CFG.defaults.ambientTemp,
    CurrentRPM: 0,
    CurrentTorque: 0,
    PieceCounter: 0,
    CycleTimeMs: 0,
  },
  sensorActuatorData: {},
  alarms: [],
  lastDataTs: Date.now(),
};

flow.set("aas_${cfg.baseTopic}_live", live);
flow.set("aas_${cfg.baseTopic}_events", []);

msg.payload = {
  cpsId: CFG.cpsId,
  formalCpsId: CFG.formalCpsId,
  cpsName: CFG.cpsName,
  baseTopic: CFG.baseTopic,
  playEnabled: false,
  status: "parado",
  ts: new Date().toISOString(),
};

return [
  msg,
  {
    _log: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      cpsName: CFG.cpsName,
      baseTopic: CFG.baseTopic,
      level: "INFO",
      eventType: "CPS_INITIALIZED",
      sourceNode: "Init estado PLAY",
      payload: msg.payload,
    },
  },
];`;
}

function buildSimulationCode(cfg, replacementMode = false) {
  return `const CFG = ${configLiteral(cfg)};

function valueForSensor(sensorId) {
  if (${replacementMode ? "true" : "false"}) {
    if (/temperature/i.test(sensorId)) return CFG.defaults.ambientTemp;
    if (/voltage/i.test(sensorId)) return 24;
    return 0;
  }

  if (/temperature/i.test(sensorId)) return Number((CFG.defaults.ambientTemp + Math.random() * 8).toFixed(1));
  if (/voltage/i.test(sensorId)) return 24;
  if (/emergency/i.test(sensorId)) return 0;
  if (/level/i.test(sensorId)) return Math.floor(Math.random() * 3);
  if (/counter/i.test(sensorId)) return Math.floor(Math.random() * 200);
  return Math.random() > 0.35 ? 1 : 0;
}

const simulated = {};
for (const sensor of CFG.sensors) {
  simulated[sensor.idShort] = valueForSensor(sensor.idShort);
}

return {
  payload: {
    [CFG.baseTopic]: simulated,
  },
};`;
}

function buildImmediatePlayDataCode(cfg) {
  return buildSimulationCode(cfg, false);
}

function buildControlLifecycleCode(cfg) {
  return `let payload = msg.payload;
if (typeof payload === "string") {
  try {
    payload = JSON.parse(payload);
  } catch (error) {
    payload = { action: String(payload).trim().toLowerCase() };
  }
}

const CFG = ${configLiteral(cfg)};
const action = String(payload.action || payload.command || payload.cmd || "").trim().toLowerCase();

function buildStatusMsg(state, playEnabled, healthScore = 50, healthLabel = "unknown", summaryText = "") {
  return {
    topic: CFG.topicContract.status,
    payload: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      cpsName: CFG.cpsName,
      state,
      playEnabled,
      healthScore,
      healthLabel,
      featureCount: CFG.functions.length,
      summary: summaryText || {
        active: 0,
        maintenance: 0,
        awaiting_replacement: 0,
        failure: 0,
        unknown: 0,
      },
      ts: Date.now(),
    },
    qos: 1,
    retain: true,
  };
}

function buildLog(eventType, payloadData, level = "INFO", topic = null) {
  return {
    _log: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      cpsName: CFG.cpsName,
      baseTopic: CFG.baseTopic,
      level,
      eventType,
      sourceNode: "Controlar PLAY/STOP",
      topic,
      payload: payloadData,
    },
  };
}

if (action === "play") {
  flow.set("playEnabled", true);
  flow.set("maintenanceInProgress", false);
  flow.set("autoReturnAfterMaintenance", false);
  flow.set("lastLifecycleReason", "manual_play");

  const ackMsg = {
    topic: CFG.topicContract.ack,
    payload: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      action: "play",
      ok: true,
      playEnabled: true,
      status: "rodando",
      ts: new Date().toISOString(),
    },
    qos: 1,
    retain: false,
  };

  const triggerMsg = {
    topic: \`\${CFG.baseTopic}/internal/resume\`,
    payload: {
      trigger: "resume_operation",
      playEnabled: true,
      ts: Date.now(),
    },
  };

  return [
    ackMsg,
    triggerMsg,
    buildStatusMsg("running", true, 100, "healthy", "PLAY command accepted. CPS resumed operation."),
    buildLog("COMMAND_PLAY_ACCEPTED", ackMsg.payload, "INFO", ackMsg.topic),
  ];
}

if (action === "stop") {
  flow.set("playEnabled", false);
  flow.set("lastLifecycleReason", "manual_stop");

  const ackMsg = {
    topic: CFG.topicContract.ack,
    payload: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      action: "stop",
      ok: true,
      playEnabled: false,
      status: "parado",
      ts: new Date().toISOString(),
    },
    qos: 1,
    retain: false,
  };

  return [
    ackMsg,
    null,
    buildStatusMsg("stopped", false, 50, "unknown", "STOP command accepted. CPS stopped."),
    buildLog("COMMAND_STOP_ACCEPTED", ackMsg.payload, "WARN", ackMsg.topic),
  ];
}

if (action === "unplug") {
  flow.set("playEnabled", false);
  flow.set("lastLifecycleReason", "manual_unplug");

  const ackMsg = {
    topic: CFG.topicContract.ack,
    payload: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      action: "unplug",
      ok: true,
      playEnabled: false,
      status: "unplugged",
      ts: new Date().toISOString(),
    },
    qos: 1,
    retain: false,
  };

  return [
    ackMsg,
    null,
    buildStatusMsg("unplugged", false, 0, "failure", "UNPLUG command accepted. CPS disconnected from operation."),
    buildLog("COMMAND_UNPLUG_ACCEPTED", ackMsg.payload, "WARN", ackMsg.topic),
  ];
}

return [null, null, null, buildLog("INVALID_COMMAND", { commandReceived: action, originalPayload: msg.payload, ts: Date.now() }, "ERROR", msg.topic || null)];`;
}

function buildFeatureStateCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const playEnabled = flow.get("playEnabled") === true;
if (!playEnabled) {
  return null;
}

const PRIMARY_FEATURE = CFG.functions[0]?.idShort || "runtime_feature";
const KEY_LAST_STATE = \`lastState:\${CFG.baseTopic}:\${PRIMARY_FEATURE}\`;
const KEY_LAST_SEEN = \`lastSeen:\${CFG.baseTopic}:\${PRIMARY_FEATURE}\`;
const KEY_LAST_STATUS = \`lastStatus:\${CFG.baseTopic}:\${PRIMARY_FEATURE}\`;
const now = Date.now();
const isTick = msg.payload === "tick" || msg.tick === true;

function normalizeSensorKey(key) {
  return String(key || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").toLowerCase();
}

function lookupValue(source, aliases, fallback = null) {
  for (const alias of aliases) {
    if (Object.prototype.hasOwnProperty.call(source, alias)) return source[alias];
    const normalizedAlias = normalizeSensorKey(alias);
    for (const [key, value] of Object.entries(source)) {
      if (normalizeSensorKey(key) === normalizedAlias) return value;
    }
  }
  return fallback;
}

function normalizeSensorValue(value, sensorId) {
  if (value == null || value === "") {
    if (/temperature/i.test(sensorId)) return CFG.defaults.ambientTemp;
    if (/voltage/i.test(sensorId)) return 24;
    return 0;
  }
  if (typeof value === "boolean") return value ? 1 : 0;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber)) return asNumber;
  const text = String(value).trim().toLowerCase();
  if (["true", "on", "closed", "present", "active"].includes(text)) return 1;
  if (["false", "off", "open", "absent", "inactive"].includes(text)) return 0;
  return value;
}

function extractRawData(payload) {
  if (payload && typeof payload === "object") {
    if (payload[CFG.baseTopic] && typeof payload[CFG.baseTopic] === "object") return payload[CFG.baseTopic];
    if (payload.data && typeof payload.data === "object") return payload.data;
    if (payload.planta2 && typeof payload.planta2 === "object") return payload.planta2;
    return payload;
  }
  return {};
}

function buildFunctionSummary(status) {
  return CFG.functions.map((fn) => ({
    feature: fn.idShort,
    status,
    topic: fn.stateTopicTemplate,
  }));
}

function buildStatusPayload(status, details) {
  return {
    status,
    ts: now,
    feature: PRIMARY_FEATURE,
    cpsId: CFG.cpsId,
    formalCpsId: CFG.formalCpsId,
    details: {
      ...details,
      functions: buildFunctionSummary(status),
    },
  };
}

function buildStateOutput(statusPayload) {
  return {
    topic: CFG.functions[0]?.stateTopicTemplate || \`\${CFG.baseTopic}/feat/\${PRIMARY_FEATURE}/$state\`,
    payload: statusPayload,
    retain: true,
    qos: 1,
  };
}

function buildAwaitingOutput(statusPayload) {
  if (statusPayload.status !== "awaiting_replacement") return null;
  return {
    topic: CFG.topicContract.alarm,
    payload: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      cpsName: CFG.cpsName,
      severity: "warning",
      feature: PRIMARY_FEATURE,
      status: statusPayload.status,
      reason: statusPayload.details?.reason || "no_recent_data",
      ts: statusPayload.ts,
    },
    qos: 1,
    retain: false,
  };
}

function buildSensorDataOutput(sensorState) {
  return {
    topic: \`\${CFG.baseTopic}/sensordata\`,
    payload: sensorState,
    retain: false,
    qos: 1,
  };
}

function buildLog(eventType, payload, level = "INFO", topic = null) {
  return {
    _log: {
      cpsId: CFG.cpsId,
      formalCpsId: CFG.formalCpsId,
      cpsName: CFG.cpsName,
      baseTopic: CFG.baseTopic,
      feature: PRIMARY_FEATURE,
      level,
      eventType,
      sourceNode: "Gerar estado da funcionalidade principal",
      topic,
      payload,
    },
  };
}`;
}

function buildHealthCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const p = msg.payload || {};
const status = String(p.status || "").toLowerCase().trim();

let healthScore = 50;
let healthLabel = "unknown";
if (status === "active") {
  healthScore = 100;
  healthLabel = "healthy";
} else if (status === "maintenance") {
  healthScore = 60;
  healthLabel = "warning";
} else if (status === "awaiting_replacement") {
  healthScore = 20;
  healthLabel = "critical";
} else if (status === "failure") {
  healthScore = 0;
  healthLabel = "failure";
}

msg.topic = CFG.topicContract.health;
msg.payload = {
  cpsId: CFG.cpsId,
  formalCpsId: CFG.formalCpsId,
  cpsName: CFG.cpsName,
  feature: p.feature || CFG.functions[0]?.idShort || "runtime_feature",
  sourceStatus: status || "unknown",
  healthScore,
  healthLabel,
  ts: Date.now(),
};
msg.qos = 1;
msg.retain = true;
return msg;`;
}

function buildGlobalStateCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const p = msg.payload || {};
const featureStatus = String(p.status || "").toLowerCase().trim();
const playEnabled = flow.get("playEnabled") === true;
const functions = Array.isArray(p.details?.functions) && p.details.functions.length ? p.details.functions : CFG.functions.map((fn) => ({ feature: fn.idShort, status: featureStatus || "unknown" }));

const summary = { active: 0, maintenance: 0, awaiting_replacement: 0, failure: 0, unknown: 0 };
for (const item of functions) {
  const status = String(item.status || "unknown").toLowerCase();
  if (Object.prototype.hasOwnProperty.call(summary, status)) summary[status] += 1;
  else summary.unknown += 1;
}

let healthScore = 50;
let healthLabel = "unknown";
if (summary.failure > 0) {
  healthScore = 0;
  healthLabel = "failure";
} else if (summary.awaiting_replacement > 0) {
  healthScore = 20;
  healthLabel = "critical";
} else if (summary.maintenance > 0) {
  healthScore = 60;
  healthLabel = "warning";
} else if (summary.active > 0) {
  healthScore = 100;
  healthLabel = "healthy";
}

let globalState = "ready";
if (!playEnabled) globalState = "stopped";
else if (summary.failure > 0) globalState = "failure";
else if (summary.awaiting_replacement > 0) globalState = "awaiting_replacement";
else if (summary.maintenance > 0) globalState = "maintenance";
else if (summary.active > 0) globalState = "running";

msg.topic = CFG.topicContract.status;
msg.payload = {
  cpsId: CFG.cpsId,
  formalCpsId: CFG.formalCpsId,
  cpsName: CFG.cpsName,
  state: globalState,
  playEnabled,
  healthScore,
  healthLabel,
  featureCount: CFG.functions.length,
  summary,
  ts: Date.now(),
};
msg.qos = 1;
msg.retain = true;
return msg;`;
}

function buildSensorDataCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const payload = msg.payload && typeof msg.payload === "object" ? msg.payload : {};
const sensorData = {};
for (const sensor of CFG.sensors) {
  const value = payload[sensor.idShort];
  sensorData[sensor.idShort] = value == null ? sensor.defaultValue ?? 0 : value;
}

const live = flow.get("aas_${cfg.baseTopic}_live") || {};
live.sensorActuatorData = sensorData;
live.lastDataTs = Date.now();
flow.set("aas_${cfg.baseTopic}_live", live);

msg.topic = \`\${CFG.baseTopic}/sensordata\`;
msg.payload = sensorData;
msg.qos = 1;
msg.retain = true;
return msg;`;
}

function buildOperationalDataCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const statusMsg = msg.payload || {};
const live = flow.get("aas_${cfg.baseTopic}_live") || {};
const current = live.operationalData || {};
const playEnabled = flow.get("playEnabled") === true;
const featureStatus = String(statusMsg.status || live.feature?.status || "").toLowerCase().trim();
const sensor = live.sensorActuatorData || {};

let pieceCounter = Number(current.PieceCounter ?? flow.get("${cfg.baseTopic}_pieceCounter") ?? 0);
let motorTemperature = Number(current.CurrentTemperature ?? CFG.defaults.ambientTemp);
let currentRPM = Number(current.CurrentRPM ?? 0);
let currentTorque = Number(current.CurrentTorque ?? 0);
let cycleTimeMs = Number(current.CycleTimeMs ?? 0);

if (playEnabled && featureStatus === "active") {
  pieceCounter += 1;
  currentRPM = CFG.defaults.rpmNominal;
  currentTorque = Number((CFG.defaults.torqueBase + Math.random() * CFG.defaults.torqueJitter).toFixed(1));
  motorTemperature = Number(Math.min(CFG.defaults.criticalTemp, motorTemperature + 0.4).toFixed(1));
  cycleTimeMs = CFG.defaults.idealCycleTimeMs;
} else {
  currentRPM = 0;
  currentTorque = 0;
  motorTemperature = Number(Math.max(CFG.defaults.ambientTemp, motorTemperature - 0.2).toFixed(1));
  cycleTimeMs = 0;
}

if (sensor.MotorTemperature != null && Number.isFinite(Number(sensor.MotorTemperature))) {
  motorTemperature = Number(sensor.MotorTemperature);
}

const operationalData = {
  OperationMode: playEnabled ? (featureStatus === "active" ? "play" : "idle") : "stop",
  CurrentTemperature: motorTemperature,
  CurrentRPM: currentRPM,
  CurrentTorque: currentTorque,
  PieceCounter: Math.round(pieceCounter),
  CycleTimeMs: Math.round(cycleTimeMs),
};

flow.set("${cfg.baseTopic}_pieceCounter", operationalData.PieceCounter);
live.operationalData = operationalData;
live.lastDataTs = Date.now();
flow.set("aas_${cfg.baseTopic}_live", live);

msg.topic = \`\${CFG.baseTopic}/operationaldata\`;
msg.payload = operationalData;
msg.qos = 1;
msg.retain = true;
return msg;`;
}

function buildTelemetryCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const playEnabled = flow.get("playEnabled") === true;
const live = flow.get("aas_${cfg.baseTopic}_live") || {};
const sensor = live.sensorActuatorData || {};
const featureStatus = String(live.feature?.status || "").toLowerCase();
const now = Date.now();

let pieceCounter = Number(flow.get("telemetry_pieceCounter") ?? live.operationalData?.PieceCounter ?? 0);
let temperature = Number(flow.get("telemetry_temperature") ?? live.operationalData?.CurrentTemperature ?? CFG.defaults.ambientTemp);
let lastIncrementTs = Number(flow.get("telemetry_lastIncrementTs") ?? now);

const activeSignals = Object.entries(sensor)
  .filter(([sensorId]) => !/voltage/i.test(sensorId))
  .map(([, value]) => Number(value))
  .filter((value) => Number.isFinite(value) && value > 0).length;

const machineActive = playEnabled && featureStatus === "active" && activeSignals > 0;
if (machineActive && now - lastIncrementTs >= CFG.defaults.pieceIncrementMs) {
  pieceCounter += 1;
  lastIncrementTs = now;
}

const cycleTimeMs = machineActive ? Math.max(0, now - lastIncrementTs) : 0;
const currentRPM = machineActive ? CFG.defaults.rpmNominal + Math.floor(Math.random() * CFG.defaults.rpmJitter) : 0;
const currentTorque = machineActive ? Number((CFG.defaults.torqueBase + Math.random() * CFG.defaults.torqueJitter).toFixed(1)) : 0;
const targetTemp = machineActive ? CFG.defaults.workingTemp : CFG.defaults.ambientTemp;
temperature = Number((temperature + ((targetTemp - temperature) * 0.18)).toFixed(1));

const payload = {
  CurrentTemperature: temperature,
  CurrentRPM: currentRPM,
  CurrentTorque: currentTorque,
  PieceCounter: pieceCounter,
  CycleTimeMs: Math.round(cycleTimeMs),
  OperationMode: playEnabled ? (machineActive ? "play" : "idle") : "stop",
  ts: now,
};

flow.set("telemetry_pieceCounter", pieceCounter);
flow.set("telemetry_temperature", temperature);
flow.set("telemetry_lastIncrementTs", lastIncrementTs);
live.operationalData = { ...(live.operationalData || {}), ...payload };
live.lastDataTs = now;
flow.set("aas_${cfg.baseTopic}_live", live);

msg.topic = CFG.topicContract.data;
msg.payload = payload;
return msg;`;
}

function buildOeeCode(cfg) {
  return `const CFG = ${configLiteral(cfg)};
const now = Date.now();
const p = msg.payload || {};
const playEnabled = flow.get("playEnabled") === true;
const featureStatus = String(p.status || p.sourceStatus || p.process?.featureStatus || "").toLowerCase().trim();
const live = flow.get("aas_${cfg.baseTopic}_live") || {};
const op = live.operationalData || {};

const currentTemperature = Number(op.CurrentTemperature ?? CFG.defaults.ambientTemp);
const currentRPM = Number(op.CurrentRPM ?? 0);
const currentTorque = Number(op.CurrentTorque ?? 0);
const cycleTimeMs = Number(op.CycleTimeMs ?? 0);
const pieceCounterAbs = Number(op.PieceCounter ?? 0);
const IDEAL_CYCLE_TIME_MS = CFG.defaults.idealCycleTimeMs;
const DOWNTIME_STATES = new Set(["maintenance", "awaiting_replacement", "failure", "stopped", "unplugged"]);

const prevTs = Number(flow.get("oee_prevTs") || now);
const prevStatus = String(flow.get("oee_prevStatus") || "").toLowerCase().trim();
const prevPlayEnabled = flow.get("oee_prevPlayEnabled") === true;
const prevPieceCounterAbs = Number(flow.get("oee_prevPieceCounterAbs") ?? pieceCounterAbs);

let plannedProductionTimeMs = Number(flow.get("oee_plannedProductionTimeMs") || 0);
let downtimeMs = Number(flow.get("oee_downtimeMs") || 0);
let operatingTimeMs = Number(flow.get("oee_operatingTimeMs") || 0);
let totalPieces = Number(flow.get("oee_totalPieces") || 0);
let goodPieces = Number(flow.get("oee_goodPieces") || 0);
let rejectPieces = Number(flow.get("oee_rejectPieces") || 0);

const deltaMs = Math.max(0, now - prevTs);
if (prevPlayEnabled) plannedProductionTimeMs += deltaMs;
if (prevPlayEnabled && DOWNTIME_STATES.has(prevStatus)) downtimeMs += deltaMs;
if (prevPlayEnabled && !DOWNTIME_STATES.has(prevStatus)) operatingTimeMs += deltaMs;

let producedDelta = pieceCounterAbs - prevPieceCounterAbs;
if (!Number.isFinite(producedDelta) || producedDelta < 0) producedDelta = 0;
totalPieces += producedDelta;

let rejectDelta = Number(p.rejectPiecesDelta ?? p.scrapDelta ?? p.badPiecesDelta ?? 0);
if (!Number.isFinite(rejectDelta) || rejectDelta < 0) rejectDelta = 0;
if (rejectDelta === 0 && producedDelta > 0) {
  let rejectProbability = 0;
  if (currentTemperature >= CFG.defaults.warningTemp) rejectProbability += 0.05;
  if (currentTorque > CFG.defaults.torqueBase * 1.3) rejectProbability += 0.05;
  if (cycleTimeMs > IDEAL_CYCLE_TIME_MS * 1.5) rejectProbability += 0.05;
  if (featureStatus === "awaiting_replacement") rejectProbability += 0.15;
  if (featureStatus === "maintenance") rejectProbability += 0.08;
  for (let i = 0; i < producedDelta; i += 1) {
    if (Math.random() < rejectProbability) rejectDelta += 1;
  }
}

rejectPieces += rejectDelta;
goodPieces += Math.max(0, producedDelta - rejectDelta);
if (goodPieces > totalPieces) goodPieces = totalPieces;
if (rejectPieces > totalPieces) rejectPieces = totalPieces;

const availability = plannedProductionTimeMs > 0 ? operatingTimeMs / plannedProductionTimeMs : 0;
let performanceAccumulated = operatingTimeMs > 0 ? (IDEAL_CYCLE_TIME_MS * totalPieces) / operatingTimeMs : 0;
if (!Number.isFinite(performanceAccumulated) || performanceAccumulated < 0) performanceAccumulated = 0;
performanceAccumulated = Math.min(performanceAccumulated, 1);

let deltaOperatingTimeMs = 0;
if (prevPlayEnabled && !DOWNTIME_STATES.has(prevStatus)) deltaOperatingTimeMs = deltaMs;
let performanceInstant = null;
if (deltaOperatingTimeMs > 0 && producedDelta > 0) {
  performanceInstant = (IDEAL_CYCLE_TIME_MS * producedDelta) / deltaOperatingTimeMs;
}
if (!Number.isFinite(performanceInstant) || performanceInstant < 0) performanceInstant = null;

let lastPerformanceDisplay = Number(flow.get("oee_lastPerformanceDisplay"));
if (!Number.isFinite(lastPerformanceDisplay)) lastPerformanceDisplay = performanceAccumulated;
let performanceDisplay = (0.25 * (performanceInstant !== null ? performanceInstant : lastPerformanceDisplay)) + (0.75 * lastPerformanceDisplay);
if (!Number.isFinite(performanceDisplay) || performanceDisplay < 0) performanceDisplay = 0;
performanceDisplay = Math.min(performanceDisplay, 1);
flow.set("oee_lastPerformanceDisplay", performanceDisplay);

const quality = totalPieces > 0 ? goodPieces / totalPieces : 1;
const oee = availability * performanceAccumulated * quality;

flow.set("oee_prevTs", now);
flow.set("oee_prevStatus", featureStatus);
flow.set("oee_prevPlayEnabled", playEnabled);
flow.set("oee_prevPieceCounterAbs", pieceCounterAbs);
flow.set("oee_plannedProductionTimeMs", plannedProductionTimeMs);
flow.set("oee_downtimeMs", downtimeMs);
flow.set("oee_operatingTimeMs", operatingTimeMs);
flow.set("oee_totalPieces", totalPieces);
flow.set("oee_goodPieces", goodPieces);
flow.set("oee_rejectPieces", rejectPieces);

msg.topic = CFG.topicContract.oee;
msg.payload = {
  cpsId: CFG.cpsId,
  formalCpsId: CFG.formalCpsId,
  cpsName: CFG.cpsName,
  availability: Number(availability.toFixed(4)),
  performance: Number(performanceDisplay.toFixed(4)),
  performanceAccumulated: Number(performanceAccumulated.toFixed(4)),
  performanceInstant: performanceInstant !== null ? Number(performanceInstant.toFixed(4)) : null,
  quality: Number(quality.toFixed(4)),
  oee: Number(oee.toFixed(4)),
  process: {
    idealCycleTimeMs: IDEAL_CYCLE_TIME_MS,
    featureStatus,
    playEnabled,
    operationMode: op.OperationMode || "unknown",
  },
  times: {
    plannedProductionTimeMs,
    downtimeMs,
    operatingTimeMs,
    deltaMs,
    deltaOperatingTimeMs,
  },
  production: {
    pieceCounterAbs,
    producedDelta,
    totalPieces,
    goodPieces,
    rejectPieces,
    rejectDelta,
  },
  telemetry: {
    currentTemperature,
    currentRPM,
    currentTorque,
    cycleTimeMs,
  },
  ts: now,
};
msg.qos = 1;
msg.retain = true;
return msg;`;
}

function buildApiDescriptionCode(cfg) {
  return `const aas = flow.get("aas_${cfg.baseTopic}_model") || {};
const live = flow.get("aas_${cfg.baseTopic}_live") || {};
msg.statusCode = 200;
msg.headers = { "Content-Type": "application/json" };
msg.payload = {
  cpsId: aas?.shell?.cpsId || "${cfg.cpsId}",
  formalCpsId: aas?.shell?.formalCpsId || "${cfg.formalCpsId}",
  assetName: aas?.shell?.assetName || "${cfg.cpsName}",
  aasId: aas?.shell?.id || "",
  aasIdShort: aas?.shell?.idShort || "",
  description: aas?.shell?.description || "",
  manufacturer: aas?.shell?.manufacturer || "",
  assetType: aas?.shell?.assetType || "",
  serialNumber: aas?.shell?.serialNumber || "",
  globalAssetId: aas?.shell?.globalAssetId || "",
  dashboardUrl: aas?.documents?.DashboardURL || "",
  thumbnailUrl: aas?.publicUrls?.thumbnailUrl || "",
  datasheetUrl: aas?.publicUrls?.pdfUrl || "",
  scientificReportUrl: aas?.publicUrls?.scientificReportUrl || "",
  currentState: live?.status?.state || "unknown",
  ts: new Date().toISOString(),
};
return msg;`;
}

function buildApiSummaryCode(cfg) {
  return `const aas = flow.get("aas_${cfg.baseTopic}_model") || {};
const live = flow.get("aas_${cfg.baseTopic}_live") || {};
const status = live.status || {};
const health = live.health || {};
const oee = live.oee || {};
const op = live.operationalData || {};
const feature = live.feature || {};
msg.statusCode = 200;
msg.headers = { "Content-Type": "application/json" };
msg.payload = {
  cpsId: aas?.shell?.cpsId || "${cfg.cpsId}",
  formalCpsId: aas?.shell?.formalCpsId || "${cfg.formalCpsId}",
  assetName: aas?.shell?.assetName || "${cfg.cpsName}",
  state: status.state || "unknown",
  playEnabled: !!status.playEnabled,
  healthScore: Number(status.healthScore ?? health.healthScore ?? 0),
  healthLabel: status.healthLabel || health.healthLabel || "unknown",
  oee: Number(oee.oee ?? 0),
  availability: Number(oee.availability ?? 0),
  performance: Number(oee.performance ?? 0),
  quality: Number(oee.quality ?? 0),
  currentTemperature: Number(op.CurrentTemperature ?? 0),
  currentRPM: Number(op.CurrentRPM ?? 0),
  currentTorque: Number(op.CurrentTorque ?? 0),
  pieceCounter: Number(op.PieceCounter ?? 0),
  cycleTimeMs: Number(op.CycleTimeMs ?? 0),
  operationMode: op.OperationMode || "unknown",
  featureName: feature.feature || "${cfg.functions[0]?.idShort || "runtime_feature"}",
  featureStatus: feature.status || "unknown",
  functions: Array.isArray(feature.functions) ? feature.functions : [],
  currentPhase: aas?.lifecycleIntegration?.CurrentPhase || "unknown",
  supportedPhases: aas?.lifecycleIntegration?.SupportedPhases || "",
  ts: new Date().toISOString(),
};
return msg;`;
}

function buildApiIndicatorsCode(cfg) {
  return `const live = flow.get("aas_${cfg.baseTopic}_live") || {};
const oee = live.oee || {};
const health = live.health || {};
const status = live.status || {};
const op = live.operationalData || {};
msg.statusCode = 200;
msg.headers = { "Content-Type": "application/json" };
msg.payload = {
  health: { score: Number(status.healthScore ?? health.healthScore ?? 0), label: status.healthLabel || health.healthLabel || "unknown" },
  oee: {
    value: Number(oee.oee ?? 0),
    availability: Number(oee.availability ?? 0),
    performance: Number(oee.performance ?? 0),
    quality: Number(oee.quality ?? 0),
    oeePct: Number((Number(oee.oee ?? 0) * 100).toFixed(2)),
    availabilityPct: Number((Number(oee.availability ?? 0) * 100).toFixed(2)),
    performancePct: Number((Number(oee.performance ?? 0) * 100).toFixed(2)),
    qualityPct: Number((Number(oee.quality ?? 0) * 100).toFixed(2)),
  },
  operational: {
    currentTemperature: Number(op.CurrentTemperature ?? 0),
    currentRPM: Number(op.CurrentRPM ?? 0),
    currentTorque: Number(op.CurrentTorque ?? 0),
    pieceCounter: Number(op.PieceCounter ?? 0),
    cycleTimeMs: Number(op.CycleTimeMs ?? 0),
    operationMode: op.OperationMode || "unknown",
  },
  ts: new Date().toISOString(),
};
return msg;`;
}
