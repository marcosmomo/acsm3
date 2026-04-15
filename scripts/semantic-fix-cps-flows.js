const fs = require("fs");
const path = require("path");

const projectRoot = process.cwd();

const TARGETS = [
  {
    baseTopic: "cps3",
    formalCpsId: "CPS-003",
    aasPath: path.join(projectRoot, "cps-defs", "cps3.json"),
    flowPath: path.join(projectRoot, "node-red", "cps3-flow.json"),
    profile: {
      idealCycleTimeMs: 4500,
      ambientTemp: 26,
      activeCheck: "return pressure > 10 || load > 10 || Math.abs(stroke) > 0.5;",
      idleCheck: "return pressure <= 1 && load <= 1 && Math.abs(stroke) <= 0.2 && vibration <= 0.2;",
      normalSensorObject: `{
    Carga_Cilindro: Number((35 + Math.random() * 40).toFixed(1)),
    Temperatura_Matriz: Number((680 + Math.random() * 140).toFixed(1)),
    Vibracao_Estrutural: Number((1.5 + Math.random() * 3.2).toFixed(2)),
    Deslocamento_Puncao: Number((20 + Math.random() * 8).toFixed(2)),
    Pressao_Hidraulica: Number((110 + Math.random() * 45).toFixed(1))
  }`,
      replacementSensorObject: `{
    Carga_Cilindro: 0,
    Temperatura_Matriz: 26,
    Vibracao_Estrutural: 0,
    Deslocamento_Puncao: 0,
    Pressao_Hidraulica: 0
  }`,
    },
  },
  {
    baseTopic: "cps8",
    formalCpsId: "CPS-008",
    aasPath: path.join(projectRoot, "cps-defs", "cps8.json"),
    flowPath: path.join(projectRoot, "node-red", "cps8-flow.json"),
    profile: {
      idealCycleTimeMs: 3500,
      ambientTemp: 24,
      activeCheck: "return emergencyStop === 0 && (loadPresent === 1 || doorClosed === 1 || level > 0);",
      idleCheck: "return emergencyStop === 0 && loadPresent === 0 && doorClosed === 0 && level === 0;",
      normalSensorObject: `{
    NominalVoltage_24V: 24,
    Position_Level: Math.floor(Math.random() * 4),
    DoorClosed_Sensor: Math.random() > 0.25 ? 1 : 0,
    Load_Present: Math.random() > 0.45 ? 1 : 0,
    MotorTemperature: Number((38 + Math.random() * 14).toFixed(1)),
    EmergencyStop: 0
  }`,
      replacementSensorObject: `{
    NominalVoltage_24V: 24,
    Position_Level: 0,
    DoorClosed_Sensor: 0,
    Load_Present: 0,
    MotorTemperature: 24,
    EmergencyStop: 0
  }`,
    },
  },
  {
    baseTopic: "cps9",
    formalCpsId: "CPS-009",
    aasPath: path.join(projectRoot, "cps-defs", "cps9.json"),
    flowPath: path.join(projectRoot, "node-red", "cps9-flow.json"),
    profile: {
      idealCycleTimeMs: 3000,
      ambientTemp: 24,
      activeCheck: "return entry === 1 || left === 1 || right === 1 || producedDelta > 0;",
      idleCheck: "return entry === 0 && left === 0 && right === 0 && producedDelta === 0;",
      normalSensorObject: `{
    NominalVoltage_24V: 24,
    PartCount_Total: Number(flow.get("telemetry_pieceCounter") || 0),
    EntrySensor_Photo: Math.random() > 0.55 ? 1 : 0,
    LeftChute_Photo: Math.random() > 0.7 ? 1 : 0,
    RightChute_Photo: Math.random() > 0.7 ? 1 : 0,
    MotorTemperature: Number((34 + Math.random() * 12).toFixed(1))
  }`,
      replacementSensorObject: `{
    NominalVoltage_24V: 24,
    PartCount_Total: Number(flow.get("telemetry_pieceCounter") || 0),
    EntrySensor_Photo: 0,
    LeftChute_Photo: 0,
    RightChute_Photo: 0,
    MotorTemperature: 24
  }`,
    },
  },
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function getSpecificAssetId(shell, name) {
  return (shell.assetInformation?.specificAssetIds || []).find((item) => item.name === name)?.value || null;
}

function parseAas(aasPath) {
  const aas = readJson(aasPath);
  const shell = aas.assetAdministrationShells[0];
  const functionsSubmodel = aas.submodels.find((item) => item.idShort === "Functions");
  const sensorsSubmodel = aas.submodels.find((item) => item.idShort === "Sensors");
  const functions = (functionsSubmodel?.submodelElements || []).map((entry) => {
    const values = Object.fromEntries((entry.value || []).map((item) => [item.idShort, item.value]));
    return {
      idShort: entry.idShort,
      name: values.Name || entry.idShort,
      description: values.Description || "",
      stateTopic: values.StateTopic || "",
    };
  });
  const sensors = (sensorsSubmodel?.submodelElements || []).map((entry) => entry.idShort);
  return {
    cpsName: getSpecificAssetId(shell, "assetName") || shell.idShort,
    compactCpsId: getSpecificAssetId(shell, "cpsId") || "",
    thumbnailPath: shell.assetInformation?.defaultThumbnail?.path || "",
    functions,
    sensors,
  };
}

function deepWalk(value, fn) {
  if (Array.isArray(value)) {
    return value.map((item) => deepWalk(item, fn));
  }
  if (!value || typeof value !== "object") {
    return fn(value);
  }
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    out[fn(key)] = deepWalk(child, fn);
  }
  return out;
}

function buildFeatureStateCode(cfg) {
  return `const playEnabled = flow.get("playEnabled") === true;
if (!playEnabled) {
  return null;
}

const base = "${cfg.baseTopic}";
const PLANT_KEY = "${cfg.baseTopic}";
const FEATURE = "${cfg.primaryFeature.idShort}";
const FEATURE_NAME = "${cfg.primaryFeature.name}";

const KEY_LAST_STATE = \`lastState:\${PLANT_KEY}:\${FEATURE}\`;
const KEY_LAST_SEEN = \`lastSeen:\${PLANT_KEY}:\${FEATURE}\`;
const KEY_LAST_STATUS = \`lastStatus:\${PLANT_KEY}:\${FEATURE}\`;
const KEY_LAST_COUNTER = \`lastCounter:\${PLANT_KEY}:\${FEATURE}\`;

const T_MAINT_MS = 3000;
const T_AWAIT_MS = 10000;
const now = Date.now();
const isTick = (msg.payload === "tick") || (msg.tick === true);

function normalizeValue(value) {
  if (value === true) return 1;
  if (value === false) return 0;
  const n = Number(value);
  if (Number.isFinite(n)) return n;
  const text = String(value || "").trim().toLowerCase();
  if (["true", "on", "closed", "present", "active"].includes(text)) return 1;
  if (["false", "off", "open", "absent", "inactive"].includes(text)) return 0;
  return 0;
}

function pickSource(payload) {
  if (payload && typeof payload === "object") {
    if (payload[PLANT_KEY] && typeof payload[PLANT_KEY] === "object") return payload[PLANT_KEY];
    if (payload.data && typeof payload.data === "object") return payload.data;
    return payload;
  }
  return {};
}

function buildSensorState(source) {
  return {
${cfg.sensors.map((sensor) => `    ${JSON.stringify(sensor)}: normalizeValue(source[${JSON.stringify(sensor)}])`).join(",\n")}
  };
}

function buildAwaitingOutput(baseMsg) {
  if (baseMsg?.payload?.status !== "awaiting_replacement") return null;
  return {
    topic: \`\${base}/feat/\${FEATURE}/awaiting_replacement\`,
    payload: {
      cpsId: "${cfg.formalCpsId}",
      formalCpsId: "${cfg.formalCpsId}",
      baseTopic: base,
      plant: PLANT_KEY,
      feature: FEATURE,
      featureName: FEATURE_NAME,
      status: "awaiting_replacement",
      ts: baseMsg.payload.ts,
      details: baseMsg.payload.details || {},
    },
    retain: false,
    qos: 1,
  };
}

function buildSensorDataOutput(state) {
  return {
    topic: \`\${base}/sensordata\`,
    payload: state,
    retain: false,
    qos: 1,
  };
}

function buildLog(eventType, payload, level = "INFO", topic = null) {
  return {
    _log: {
      cpsId: "${cfg.formalCpsId}",
      formalCpsId: "${cfg.formalCpsId}",
      cpsName: "${cfg.cpsName}",
      baseTopic: base,
      plant: PLANT_KEY,
      feature: FEATURE,
      featureName: FEATURE_NAME,
      level,
      eventType,
      sourceNode: "Gerar estado da funcionalidade ${cfg.primaryFeature.name}",
      topic,
      payload,
    },
  };
}

if (isTick) {
  const lastSeen = flow.get(KEY_LAST_SEEN);
  const lastState = flow.get(KEY_LAST_STATE);
  const lastStatus = flow.get(KEY_LAST_STATUS) || "maintenance";

  if (!lastSeen || !lastState) {
    const out1 = {
      topic: \`\${base}/feat/\${FEATURE}/$state\`,
      payload: {
        cpsId: "${cfg.formalCpsId}",
        formalCpsId: "${cfg.formalCpsId}",
        baseTopic: base,
        plant: PLANT_KEY,
        feature: FEATURE,
        featureName: FEATURE_NAME,
        status: "maintenance",
        ts: now,
        details: {
          origem: "tick",
          motivo: "sem_dados_iniciais",
          tempo_sem_receber_dado_ms: lastSeen ? (now - lastSeen) : null,
        },
      },
      retain: true,
      qos: 1,
    };
    flow.set(KEY_LAST_STATUS, "maintenance");
    return [out1, null, null, buildLog("FEATURE_TICK_NO_INITIAL_DATA", out1.payload, "WARN", out1.topic)];
  }

  const timeSinceSeen = now - lastSeen;
  let status = lastStatus;
  if (timeSinceSeen >= T_AWAIT_MS) status = "awaiting_replacement";
  else if (timeSinceSeen >= T_MAINT_MS) status = "maintenance";

  const prev = flow.get(KEY_LAST_STATUS) || lastStatus;
  if (status === prev) return null;

  flow.set(KEY_LAST_STATUS, status);
  const out1 = {
    topic: \`\${base}/feat/\${FEATURE}/$state\`,
    payload: {
      cpsId: "${cfg.formalCpsId}",
      formalCpsId: "${cfg.formalCpsId}",
      baseTopic: base,
      plant: PLANT_KEY,
      feature: FEATURE,
      featureName: FEATURE_NAME,
      status,
      ts: now,
      details: {
        origem: "tick",
        sensores: lastState,
        tempo_sem_receber_dado_ms: timeSinceSeen,
      },
    },
    retain: true,
    qos: 1,
  };

  return [
    out1,
    buildAwaitingOutput(out1),
    null,
    buildLog("FEATURE_STATE_CHANGED_BY_TICK", { previousStatus: prev, newStatus: status, details: out1.payload.details }, status === "awaiting_replacement" ? "WARN" : "INFO", out1.topic),
  ];
}

let raw = msg.payload;
let data;
if (Buffer.isBuffer(raw)) raw = raw.toString();

if (typeof raw === "string") {
  let str = raw.trim();
  const first = str.indexOf("{");
  const last = str.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) str = str.slice(first, last + 1);
  try {
    data = JSON.parse(str);
  } catch (e) {
    return [null, null, null, buildLog("SERIAL_INVALID_JSON", { error: e.message, raw: str }, "ERROR")];
  }
} else if (typeof raw === "object" && raw !== null) {
  data = raw;
} else {
  return [null, null, null, buildLog("SERIAL_UNEXPECTED_FORMAT", { rawType: typeof raw, raw }, "ERROR")];
}

const source = pickSource(data);
const currentState = buildSensorState(source);
const prevCounter = Number(flow.get(KEY_LAST_COUNTER) || currentState.PartCount_Total || 0);
const currentCounter = Number(currentState.PartCount_Total || 0);
const producedDelta = Math.max(0, currentCounter - prevCounter);
flow.set(KEY_LAST_COUNTER, currentCounter);

const load = Number(currentState.Carga_Cilindro || 0);
const pressure = Number(currentState.Pressao_Hidraulica || 0);
const stroke = Number(currentState.Deslocamento_Puncao || currentState["Deslocamento_Punção"] || 0);
const vibration = Number(currentState.Vibracao_Estrutural || 0);
const level = Number(currentState.Position_Level || 0);
const doorClosed = Number(currentState.DoorClosed_Sensor || 0);
const loadPresent = Number(currentState.Load_Present || 0);
const emergencyStop = Number(currentState.EmergencyStop || 0);
const entry = Number(currentState.EntrySensor_Photo || 0);
const left = Number(currentState.LeftChute_Photo || 0);
const right = Number(currentState.RightChute_Photo || 0);

const isActive = (() => { ${cfg.profile.activeCheck} })();
const isIdle = (() => { ${cfg.profile.idleCheck} })();

flow.set(KEY_LAST_SEEN, now);
flow.set(KEY_LAST_STATE, currentState);

let status = "maintenance";
if (isIdle) status = "awaiting_replacement";
else if (isActive) status = "active";

flow.set(KEY_LAST_STATUS, status);

const out1 = {
  topic: \`\${base}/feat/\${FEATURE}/$state\`,
  payload: {
    cpsId: "${cfg.formalCpsId}",
    formalCpsId: "${cfg.formalCpsId}",
    baseTopic: base,
    plant: PLANT_KEY,
    feature: FEATURE,
    featureName: FEATURE_NAME,
    status,
    ts: now,
    details: {
      origem: "serial",
      sensores: currentState,
      producedDelta,
    },
  },
  retain: true,
  qos: 1,
};

return [
  out1,
  buildAwaitingOutput(out1),
  buildSensorDataOutput(currentState),
  buildLog("FEATURE_STATE_FROM_SERIAL", { status, sensores: currentState, producedDelta, isActive, isIdle }, status === "awaiting_replacement" ? "WARN" : "INFO", out1.topic),
];`;
}

function buildNormalSimCode(cfg) {
  return `const data = ${cfg.profile.normalSensorObject};
return { payload: { ${JSON.stringify(cfg.baseTopic)}: data } };`;
}

function buildReplacementSimCode(cfg) {
  return `const data = ${cfg.profile.replacementSensorObject};
return { payload: { ${JSON.stringify(cfg.baseTopic)}: data } };`;
}

function buildDashboardCode(cfg) {
  const imageTag = cfg.thumbnailPath
    ? `<img src="${cfg.thumbnailPath}" onerror="this.style.display='none'" />`
    : "";
  return `msg.headers = { 'Content-Type': 'text/html; charset=utf-8' };
msg.payload = \`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>${cfg.compactCpsId} Dashboard</title>
<style>
body { font-family: Arial; background: #f4f6f9; margin: 0; }
.header { background: #0f3d91; color: white; padding: 20px; }
.container { padding: 20px; max-width: 1000px; margin: auto; }
.grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 10px; }
.card { background: white; padding: 14px; border-radius: 8px; box-shadow: 0 3px 10px rgba(0,0,0,0.1); }
.card h3 { font-size: 12px; color: #777; margin: 0; }
.card b { font-size: 20px; }
.buttons { margin-top: 15px; display: flex; gap: 10px; }
.btn { flex:1; padding: 10px; text-align:center; color:white; text-decoration:none; border-radius:6px; }
.json { background:#1f6fbf; }
.pdf { background:#8e24aa; }
.timeline { margin-top:20px; }
.timeline-item { background:white; padding:10px; margin-bottom:8px; border-left:4px solid #1976d2; border-radius:6px; }
img { max-width:200px; margin-top:10px; }
@media (max-width: 900px) { .grid { grid-template-columns: repeat(2,1fr); } }
@media (max-width: 520px) { .grid { grid-template-columns: 1fr; } .buttons { flex-direction: column; } }
</style>
</head>
<body>
<div class="header">
  <h1>${cfg.compactCpsId} · ${cfg.cpsName}</h1>
</div>
<div class="container">
  ${imageTag}
  <div class="grid">
    <div class="card"><h3>CPS ID</h3><b>${cfg.formalCpsId}</b></div>
    <div class="card"><h3>Estado</h3><b id="state">--</b></div>
    <div class="card"><h3>Health</h3><b id="health">--</b></div>
    <div class="card"><h3>OEE</h3><b id="oee">--</b></div>
  </div>
  <div class="grid" style="margin-top:10px;">
    <div class="card"><h3>Temperatura</h3><b id="temp">--</b></div>
    <div class="card"><h3>Peças</h3><b id="counter">--</b></div>
    <div class="card"><h3>Broker</h3><b>MQTT</b></div>
    <div class="card"><h3>Ativo</h3><b>${cfg.primaryFeature.name}</b></div>
  </div>
  <div class="buttons">
    <a class="btn json" href="/api/${cfg.baseTopic}/log/json" target="_blank">JSON</a>
    <a class="btn pdf" href="/api/${cfg.baseTopic}/report/scientific/pdf" target="_blank">PDF</a>
  </div>
  <div class="timeline">
    <h3>Últimos eventos</h3>
    <div id="timeline"></div>
  </div>
</div>
<script>
async function loadSummary() {
  try {
    const res = await fetch('/api/${cfg.baseTopic}/summary');
    const data = await res.json();
    document.getElementById('state').innerText = data.state || '--';
    document.getElementById('health').innerText = data.healthLabel || '--';
    document.getElementById('oee').innerText = data.oee ?? '--';
    document.getElementById('temp').innerText = data.currentTemperature ?? '--';
    document.getElementById('counter').innerText = data.pieceCounter ?? '--';
  } catch (e) {
    console.log(e);
  }
}

async function loadTimeline() {
  try {
    const res = await fetch('/api/${cfg.baseTopic}/history');
    const data = await res.json();
    const div = document.getElementById('timeline');
    div.innerHTML = '';
    (data.items || []).slice(0, 10).forEach((e) => {
      const line = e.summary || e.message || '--';
      div.innerHTML += '<div class="timeline-item">' + line + '</div>';
    });
  } catch (e) {
    console.log(e);
  }
}

loadSummary();
loadTimeline();
setInterval(loadSummary, 5000);
setInterval(loadTimeline, 5000);
</script>
</body>
</html>\`;
return msg;`;
}

function applyStringFixes(flow, cfg) {
  const replacements = [
    ["planta2", cfg.baseTopic],
    ["planta 2", cfg.baseTopic.toUpperCase()],
    ["Planta 2", cfg.baseTopic.toUpperCase()],
    ["to_ship_the_part", cfg.primaryFeature.idShort],
    ["fazer expedição", cfg.primaryFeature.name],
    ["50464_Stan.png", path.basename(cfg.thumbnailPath || "")],
    ["/img/50464_Stan.png", cfg.thumbnailPath || ""],
    [`/api/${cfg.baseTopic}/timeline/recent`, `/api/${cfg.baseTopic}/history`],
    ["runtime_feature", cfg.primaryFeature.idShort],
    ["piecesExpedited", "pieceCounter"],
    ["featureCount: 1", `featureCount: ${cfg.functions.length}`],
    [`CPS-7 hoje tem 1 funcionalidade principal`, `${cfg.formalCpsId} possui ${cfg.functions.length} funcionalidades mapeadas na AAS`],
    ["unplug manual CPS-7", `unplug manual ${cfg.formalCpsId}`],
    ["Simula envio dos dados da planta 2", `Simula envio dos dados do ${cfg.compactCpsId}`],
    ["Não foi possível ler o histórico persistido do CPS-7.", `Não foi possível ler o histórico persistido do ${cfg.compactCpsId}.`],
    ["Relatório Científico CPS-7", `Relatório Científico ${cfg.compactCpsId}`],
    ["Este relatório consolida os eventos persistidos do CPS-7", `Este relatório consolida os eventos persistidos do ${cfg.compactCpsId}`],
    ['feature: null,', `feature: "${cfg.primaryFeature.idShort}",`],
    ['plant: payloadData?.plant || "', `plant: payloadData?.plant || "`],
  ];
  return deepWalk(flow, (value) => {
    if (typeof value !== "string") return value;
    let next = value;
    for (const [from, to] of replacements) {
      next = next.split(from).join(to);
    }
    return next;
  });
}

function fixNodes(flow, cfg) {
  for (const node of flow) {
    if (node.type !== "function" || typeof node.func !== "string") continue;

    if (node.func.includes("FEATURE_STATE_FROM_SERIAL") && node.func.includes("SERIAL_INVALID_JSON")) {
      node.name = `Gerar estado da funcionalidade ${cfg.primaryFeature.name}`;
      node.func = buildFeatureStateCode(cfg);
      continue;
    }

    if (node.func.includes("const dadosPlanta2") && node.func.includes("rand()")) {
      node.func = buildNormalSimCode(cfg);
      continue;
    }

    if (node.func.includes("simula replacemnt") || (node.func.includes("const dadosPlanta2") && node.func.includes(": 0"))) {
      node.func = buildReplacementSimCode(cfg);
      continue;
    }

    if (node.func.includes("<title>") && node.func.includes("Últimos eventos")) {
      node.func = buildDashboardCode(cfg);
      continue;
    }

    node.func = node.func
      .split(`featureName: feature.feature || 'runtime_feature'`).join(`featureName: feature.feature || '${cfg.primaryFeature.idShort}'`)
      .split(`feature: feature.feature || 'runtime_feature'`).join(`feature: feature.feature || '${cfg.primaryFeature.idShort}'`)
      .split(`payload?.feature || 'runtime_feature'`).join(`payload?.feature || '${cfg.primaryFeature.idShort}'`)
      .split(`plant: "cps3"`).join(`plant: "${cfg.baseTopic}"`)
      .split(`plant: "cps8"`).join(`plant: "${cfg.baseTopic}"`)
      .split(`plant: "cps9"`).join(`plant: "${cfg.baseTopic}"`)
      .split(`plant: payloadData?.plant || "${cfg.baseTopic}"`).join(`plant: payloadData?.plant || "${cfg.baseTopic}"`);
  }
  return flow;
}

function main() {
  for (const target of TARGETS) {
    const aas = parseAas(target.aasPath);
    const cfg = {
      ...target,
      ...aas,
      primaryFeature: aas.functions[0],
    };

    let flow = readJson(target.flowPath);
    flow = applyStringFixes(flow, cfg);
    flow = fixNodes(flow, cfg);
    writeJson(target.flowPath, flow);
  }
}

main();
