const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const projectRoot = process.cwd();
const sourceFlowPath = path.resolve(projectRoot, "..", "node-red", "cps7-flow.json");
const outputDir = path.join(projectRoot, "node-red");

const TARGETS = [
  {
    baseTopic: "cps3",
    compactCpsId: "CPS3",
    formalCpsId: "CPS-003",
    aasPath: path.join(projectRoot, "cps-defs", "cps3.json"),
  },
  {
    baseTopic: "cps8",
    compactCpsId: "CPS8",
    formalCpsId: "CPS-008",
    aasPath: path.join(projectRoot, "cps-defs", "cps8.json"),
  },
  {
    baseTopic: "cps9",
    compactCpsId: "CPS9",
    formalCpsId: "CPS-009",
    aasPath: path.join(projectRoot, "cps-defs", "cps9.json"),
  },
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function newId() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

function getAssetName(aasDoc) {
  const shell = aasDoc.assetAdministrationShells?.[0] || {};
  const assetIds = shell.assetInformation?.specificAssetIds || [];
  const byName = assetIds.find((entry) => entry.name === "assetName")?.value;
  return byName || shell.idShort || "Unknown_CPS";
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepReplaceStrings(input, replaceString) {
  if (Array.isArray(input)) {
    return input.map((item) => deepReplaceStrings(item, replaceString));
  }
  if (!input || typeof input !== "object") {
    return typeof input === "string" ? replaceString(input) : input;
  }
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    const nextKey = replaceString(key);
    result[nextKey] = deepReplaceStrings(value, replaceString);
  }
  return result;
}

function deepReplaceExactRefs(input, idMap) {
  if (Array.isArray(input)) {
    return input.map((item) => deepReplaceExactRefs(item, idMap));
  }
  if (!input || typeof input !== "object") {
    if (typeof input === "string" && idMap[input]) {
      return idMap[input];
    }
    return input;
  }
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    const nextKey = idMap[key] || key;
    result[nextKey] = deepReplaceExactRefs(value, idMap);
  }
  return result;
}

function createStringReplacer(target) {
  const replacements = [
    ["Transportband_50464", target.cpsName],
    ["Transportband", target.cpsName],
    ["CPS-7 Dashboard", `${target.compactCpsId} Dashboard`],
    ["CPS-7 ·", `${target.compactCpsId} ·`],
    ["CPS-007", target.formalCpsId],
    ["CPS7", target.compactCpsId],
    ["HiveMQ CPS7 Persist", `HiveMQ ${target.compactCpsId} Persist`],
    ["HiveMQ CPS7 REST", `HiveMQ ${target.compactCpsId} REST`],
    ["broker_hivemq_cps7_persist", `broker_hivemq_${target.baseTopic}_persist`],
    ["C:\\cps7-logs\\cps7-events.jsonl", `C:\\${target.baseTopic}-logs\\${target.baseTopic}-events.jsonl`],
    ["C:\\cps7-logs\\", `C:\\${target.baseTopic}-logs\\`],
    ["/data/cps7-logs/cps7-events.jsonl", `/data/${target.baseTopic}-logs/${target.baseTopic}-events.jsonl`],
    ["/data/cps7-logs/archive", `/data/${target.baseTopic}-logs/archive`],
    ["/data/cps7-logs/", `/data/${target.baseTopic}-logs/`],
    ["cps7-events.jsonl", `${target.baseTopic}-events.jsonl`],
    ["cps7-log.jsonl", `${target.baseTopic}-log.jsonl`],
    ["cps7-log-*.jsonl", `${target.baseTopic}-log-*.jsonl`],
    ["cps7-api", `${target.baseTopic}-api`],
    ["aas_cps7_", `aas_${target.baseTopic}_`],
    ["cps7 pronto", `${target.baseTopic} pronto`],
    ["cps7", target.baseTopic],
  ];

  return (value) => {
    let next = value;
    for (const [from, to] of replacements) {
      next = next.split(from).join(to);
    }
    return next;
  };
}

function remapNodeIds(flowItems) {
  const idMap = {};
  for (const item of flowItems) {
    if (!item.id) continue;
    idMap[item.id] = newId();
  }
  return deepReplaceExactRefs(flowItems, idMap);
}

function buildTarget(targetSeed) {
  const aasDoc = readJson(targetSeed.aasPath);
  return {
    ...targetSeed,
    cpsName: getAssetName(aasDoc),
  };
}

function main() {
  ensureDir(outputDir);

  const sourceFlow = readJson(sourceFlowPath);
  const createdFiles = [];

  for (const seed of TARGETS) {
    const target = buildTarget(seed);
    const replaceString = createStringReplacer(target);
    const cloned = deepClone(sourceFlow);
    const replacedStrings = deepReplaceStrings(cloned, replaceString);
    const remapped = remapNodeIds(replacedStrings);
    const outputPath = path.join(outputDir, `${target.baseTopic}-flow.json`);
    writeJson(outputPath, remapped);
    createdFiles.push(outputPath);
  }

  process.stdout.write(`${createdFiles.join("\n")}\n`);
}

main();
