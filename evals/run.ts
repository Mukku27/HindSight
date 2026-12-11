import { classifyText } from "../src/llm/heuristic.js";
import { evaluateClassification } from "./classify.js";
import { parseClassificationCases, parseRetrievalFixture } from "./fixture.js";
import classificationRaw from "./fixtures/classification.json";
import retrievalRaw from "./fixtures/retrieval.json";
import { meetsFloors } from "./floors.js";
import { formatReport } from "./report.js";
import { evaluateRetrieval } from "./retrieve.js";

const classification = await evaluateClassification(
  parseClassificationCases(classificationRaw),
  classifyText,
);
const retrieval = await evaluateRetrieval(parseRetrievalFixture(retrievalRaw));
const passed = meetsFloors(classification, retrieval);

console.log(formatReport(classification, retrieval, passed));
if (!passed) process.exit(1);
