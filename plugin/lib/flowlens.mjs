#!/usr/bin/env node
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/index.ts
import { existsSync as existsSync5, readFileSync as readFileSync8 } from "fs";
import { resolve as resolve4 } from "path";

// package.json
var version = "0.3.0";

// src/assemble.ts
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
function runAssemble(skeletonFile, partsDir, outFile) {
  let skeleton;
  try {
    skeleton = JSON.parse(readFileSync(skeletonFile, "utf8"));
  } catch (e) {
    return { code: 1, output: `error cannot read the skeleton ${skeletonFile}: ${e.message}` };
  }
  if (!Array.isArray(skeleton.children)) return { code: 1, output: "error the skeleton has no top-level children array" };
  const problems = [];
  const replaced = [];
  const stubs = [];
  skeleton.children = skeleton.children.map((node) => {
    const file = join(partsDir, `${node.id}.json`);
    if (!existsSync(file)) {
      if (node.kind !== "module" && node.kind !== "actor") stubs.push(node.id);
      return node;
    }
    let part;
    try {
      part = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      problems.push(`${file} is not valid JSON: ${e.message}`);
      return node;
    }
    if (part.id !== node.id) {
      problems.push(`${file} has id "${part.id}" but should have "${node.id}"`);
      return node;
    }
    if (part.kind === "module" || part.kind === "actor") {
      problems.push(`${file} is a ${part.kind}; a part replaces a system, feature or step`);
      return node;
    }
    replaced.push(node.id);
    return part;
  });
  if (problems.length) return { code: 1, output: problems.map((p) => `error ${p}`).join("\n") };
  writeFileSync(outFile, JSON.stringify(skeleton, null, 2) + "\n");
  const tail = stubs.length ? `
warning no part found for: ${stubs.join(", ")} (left as they are in the skeleton)` : "";
  return { code: 0, output: `assembled ${outFile}: replaced ${replaced.length} node${replaced.length === 1 ? "" : "s"} (${replaced.join(", ") || "none"}).${tail}` };
}

// src/hook.ts
import { execFileSync as execFileSync2 } from "child_process";
import { createHash as createHash2 } from "crypto";

// src/files.ts
import { createHash } from "crypto";
import { execFileSync } from "child_process";
import { readdirSync, readFileSync as readFileSync2, statSync } from "fs";
import { join as join2, posix, relative, resolve, sep } from "path";
var SOURCE = /\.(tsx?|jsx?|mjs|cjs|mts|cts|py|rb|go|rs|java|kt|swift|php|cs|c|cc|cpp|h|hpp|dart|ex|exs|scala|lua|vue|svelte|astro|html|ejs|hbs|sql|prisma|graphql|gql|proto|sh)$/i;
var NOT_LOGIC = /(^|\/)(node_modules|vendor|dist|build|out|target|coverage|__pycache__|__tests__|__mocks__|tests?|e2e|fixtures|venv|flowlens)\/|(^|\/)\.[^/]+\/|\.(test|spec|stories|min|config|d)\.[a-z]+$|(^|\/)(test_[^/]*|[^/]*_test|conftest)\.[a-z]+$/i;
var isSource = (path) => SOURCE.test(path) && !NOT_LOGIC.test(path);
var tidy = (path) => posix.normalize(path.split(sep).join("/")).replace(/^\.\//, "").replace(/\/$/, "");
function sourceFiles(root) {
  let all;
  try {
    all = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).split("\0");
  } catch {
    all = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join2(dir, entry.name), path = tidy(relative(root, full));
        if (entry.isDirectory()) {
          if (!NOT_LOGIC.test(`${path}/`)) walk(full);
        } else if (entry.isFile()) all.push(path);
      }
    };
    walk(root);
  }
  return [...new Set(all)].filter(isSource).sort();
}
function fingerprint(root, path) {
  const full = resolve(root, path);
  if (full !== root && !full.startsWith(root + sep)) return null;
  const hash = createHash("sha256");
  try {
    if (statSync(full).isDirectory()) {
      const inside = readdirSync(full).sort().filter((name) => name !== "node_modules" && !name.startsWith("."));
      inside.forEach((name) => hash.update(`${name}:${fingerprint(root, join2(path, name))}
`));
    } else hash.update(readFileSync2(full, "latin1").replace(/[ \t\r]+$/gm, "").replace(/\n{2,}/g, "\n").trim());
  } catch {
    return null;
  }
  return hash.digest("hex").slice(0, 12);
}
function mentions(root, path, text2) {
  const full = resolve(root, path);
  if (!full.startsWith(root + sep)) return null;
  try {
    return readFileSync2(full, "utf8").includes(text2);
  } catch {
    return null;
  }
}
function changedAt(root, path) {
  try {
    return statSync(resolve(root, path)).mtimeMs;
  } catch {
    return 0;
  }
}

// src/project.ts
import { existsSync as existsSync2, mkdirSync, readFileSync as readFileSync3, renameSync, writeFileSync as writeFileSync2 } from "fs";
import { basename, dirname, join as join3, resolve as resolve2 } from "path";
var MAP_DIR = "flowlens";
var PRIVATE_DIR = ".flowlens";
var paths = (root) => ({
  map: join3(root, MAP_DIR, "map.json"),
  files: join3(root, MAP_DIR, "files.json"),
  picture: join3(root, MAP_DIR, "map.svg"),
  readme: join3(root, MAP_DIR, "README.md"),
  settings: join3(root, MAP_DIR, "settings.json"),
  findings: join3(root, PRIVATE_DIR, "findings.json"),
  asked: join3(root, PRIVATE_DIR, "asked.json"),
  changes: join3(root, PRIVATE_DIR, "changes.json"),
  ignore: join3(root, PRIVATE_DIR, ".gitignore")
});
function projectRoot(file) {
  const dir = dirname(resolve2(file)), saved = basename(dir) === MAP_DIR && basename(file) === "map.json";
  return saved || basename(dir) === PRIVATE_DIR ? dirname(dir) : dir;
}
var isSavedMap = (file) => resolve2(file) === paths(projectRoot(file)).map;
function findProject(from) {
  for (let dir = resolve2(from); ; dir = dirname(dir)) {
    if (existsSync2(paths(dir).map)) return dir;
    if (dir === dirname(dir)) return null;
  }
}
function readJson(file) {
  try {
    return JSON.parse(readFileSync3(file, "utf8"));
  } catch {
    return void 0;
  }
}
function writeFile(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync2(temp, content);
  renameSync(temp, file);
}
var writeJson = (file, value) => writeFile(file, `${JSON.stringify(value, null, 2)}
`);
function readSecurity(root) {
  const saved = readJson(paths(root).findings);
  return { ...typeof saved?.checked === "string" && { checked: saved.checked }, findings: Array.isArray(saved?.findings) ? saved.findings : [] };
}
var readFindings = (root) => readSecurity(root).findings;
function allNodes(doc) {
  const out = [];
  const walk = (nodes) => nodes.forEach((n) => {
    out.push(n);
    if (n.kind !== "module" && n.kind !== "actor") walk(n.children ?? []);
  });
  walk(doc.children);
  return out;
}
var allEdges = (doc) => [...doc.edges, ...allNodes(doc).flatMap((n) => n.kind === "module" || n.kind === "actor" ? [] : n.edges ?? [])];
var today = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var filesOf = (node) => node.kind === "actor" ? [] : node.files ?? [];
function readMap(file) {
  const map = JSON.parse(readFileSync3(file, "utf8"));
  if (!isSavedMap(file) || !Array.isArray(map?.children)) return map;
  const ids = new Set(allNodes(map).map((n) => n.id)), { checked, findings } = readSecurity(projectRoot(file));
  return { ...map, ...checked && { securityChecked: checked }, vulnerabilities: findings.filter((f) => ids.has(f.nodeId)).map(({ seen: _, ...f }) => f) };
}

// src/status.ts
import { posix as posix2 } from "path";

// ../schema/src/icons.ts
var ICONS = [
  "user",
  "screen",
  "api",
  "service",
  "ai-model",
  "database",
  "storage",
  "auth",
  "external-api",
  "file-module",
  "decision",
  "webhook",
  "queue",
  "job",
  "config"
];

// ../../node_modules/zod/v3/external.js
var external_exports = {};
__export(external_exports, {
  BRAND: () => BRAND,
  DIRTY: () => DIRTY,
  EMPTY_PATH: () => EMPTY_PATH,
  INVALID: () => INVALID,
  NEVER: () => NEVER,
  OK: () => OK,
  ParseStatus: () => ParseStatus,
  Schema: () => ZodType,
  ZodAny: () => ZodAny,
  ZodArray: () => ZodArray,
  ZodBigInt: () => ZodBigInt,
  ZodBoolean: () => ZodBoolean,
  ZodBranded: () => ZodBranded,
  ZodCatch: () => ZodCatch,
  ZodDate: () => ZodDate,
  ZodDefault: () => ZodDefault,
  ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
  ZodEffects: () => ZodEffects,
  ZodEnum: () => ZodEnum,
  ZodError: () => ZodError,
  ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
  ZodFunction: () => ZodFunction,
  ZodIntersection: () => ZodIntersection,
  ZodIssueCode: () => ZodIssueCode,
  ZodLazy: () => ZodLazy,
  ZodLiteral: () => ZodLiteral,
  ZodMap: () => ZodMap,
  ZodNaN: () => ZodNaN,
  ZodNativeEnum: () => ZodNativeEnum,
  ZodNever: () => ZodNever,
  ZodNull: () => ZodNull,
  ZodNullable: () => ZodNullable,
  ZodNumber: () => ZodNumber,
  ZodObject: () => ZodObject,
  ZodOptional: () => ZodOptional,
  ZodParsedType: () => ZodParsedType,
  ZodPipeline: () => ZodPipeline,
  ZodPromise: () => ZodPromise,
  ZodReadonly: () => ZodReadonly,
  ZodRecord: () => ZodRecord,
  ZodSchema: () => ZodType,
  ZodSet: () => ZodSet,
  ZodString: () => ZodString,
  ZodSymbol: () => ZodSymbol,
  ZodTransformer: () => ZodEffects,
  ZodTuple: () => ZodTuple,
  ZodType: () => ZodType,
  ZodUndefined: () => ZodUndefined,
  ZodUnion: () => ZodUnion,
  ZodUnknown: () => ZodUnknown,
  ZodVoid: () => ZodVoid,
  addIssueToContext: () => addIssueToContext,
  any: () => anyType,
  array: () => arrayType,
  bigint: () => bigIntType,
  boolean: () => booleanType,
  coerce: () => coerce,
  custom: () => custom,
  date: () => dateType,
  datetimeRegex: () => datetimeRegex,
  defaultErrorMap: () => en_default,
  discriminatedUnion: () => discriminatedUnionType,
  effect: () => effectsType,
  enum: () => enumType,
  function: () => functionType,
  getErrorMap: () => getErrorMap,
  getParsedType: () => getParsedType,
  instanceof: () => instanceOfType,
  intersection: () => intersectionType,
  isAborted: () => isAborted,
  isAsync: () => isAsync,
  isDirty: () => isDirty,
  isValid: () => isValid,
  late: () => late,
  lazy: () => lazyType,
  literal: () => literalType,
  makeIssue: () => makeIssue,
  map: () => mapType,
  nan: () => nanType,
  nativeEnum: () => nativeEnumType,
  never: () => neverType,
  null: () => nullType,
  nullable: () => nullableType,
  number: () => numberType,
  object: () => objectType,
  objectUtil: () => objectUtil,
  oboolean: () => oboolean,
  onumber: () => onumber,
  optional: () => optionalType,
  ostring: () => ostring,
  pipeline: () => pipelineType,
  preprocess: () => preprocessType,
  promise: () => promiseType,
  quotelessJson: () => quotelessJson,
  record: () => recordType,
  set: () => setType,
  setErrorMap: () => setErrorMap,
  strictObject: () => strictObjectType,
  string: () => stringType,
  symbol: () => symbolType,
  transformer: () => effectsType,
  tuple: () => tupleType,
  undefined: () => undefinedType,
  union: () => unionType,
  unknown: () => unknownType,
  util: () => util,
  void: () => voidType
});

// ../../node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs(_arg) {
  }
  util2.assertIs = assertIs;
  function assertNever(_x) {
    throw new Error();
  }
  util2.assertNever = assertNever;
  util2.arrayToEnum = (items) => {
    const obj = {};
    for (const item of items) {
      obj[item] = item;
    }
    return obj;
  };
  util2.getValidEnumValues = (obj) => {
    const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
    const filtered = {};
    for (const k of validKeys) {
      filtered[k] = obj[k];
    }
    return util2.objectValues(filtered);
  };
  util2.objectValues = (obj) => {
    return util2.objectKeys(obj).map(function(e) {
      return obj[e];
    });
  };
  util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
    const keys = [];
    for (const key in object) {
      if (Object.prototype.hasOwnProperty.call(object, key)) {
        keys.push(key);
      }
    }
    return keys;
  };
  util2.find = (arr, checker) => {
    for (const item of arr) {
      if (checker(item))
        return item;
    }
    return void 0;
  };
  util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues(array, separator = " | ") {
    return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util2.joinValues = joinValues;
  util2.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint") {
      return value.toString();
    }
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil2) {
  objectUtil2.mergeShapes = (first, second) => {
    return {
      ...first,
      ...second
      // second overwrites first
    };
  };
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]);
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data)) {
        return ZodParsedType.array;
      }
      if (data === null) {
        return ZodParsedType.null;
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return ZodParsedType.promise;
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return ZodParsedType.map;
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return ZodParsedType.set;
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return ZodParsedType.date;
      }
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// ../../node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
var quotelessJson = (obj) => {
  const json = JSON.stringify(obj, null, 2);
  return json.replace(/"([^"]+)":/g, "$1:");
};
var ZodError = class _ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [];
    this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    };
    this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    const actualProto = new.target.prototype;
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(this, actualProto);
    } else {
      this.__proto__ = actualProto;
    }
    this.name = "ZodError";
    this.issues = issues;
  }
  format(_mapper) {
    const mapper = _mapper || function(issue) {
      return issue.message;
    };
    const fieldErrors = { _errors: [] };
    const processError = (error) => {
      for (const issue of error.issues) {
        if (issue.code === "invalid_union") {
          issue.unionErrors.map(processError);
        } else if (issue.code === "invalid_return_type") {
          processError(issue.returnTypeError);
        } else if (issue.code === "invalid_arguments") {
          processError(issue.argumentsError);
        } else if (issue.path.length === 0) {
          fieldErrors._errors.push(mapper(issue));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < issue.path.length) {
            const el = issue.path[i];
            const terminal = i === issue.path.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    };
    processError(this);
    return fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof _ZodError)) {
      throw new Error(`Not a ZodError: ${value}`);
    }
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue) => issue.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of this.issues) {
      if (sub.path.length > 0) {
        const firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [];
        fieldErrors[firstEl].push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
};
ZodError.create = (issues) => {
  const error = new ZodError(issues);
  return error;
};

// ../../node_modules/zod/v3/locales/en.js
var errorMap = (issue, _ctx) => {
  let message;
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) {
        message = "Required";
      } else {
        message = `Expected ${issue.expected}, received ${issue.received}`;
      }
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = `Invalid function arguments`;
      break;
    case ZodIssueCode.invalid_return_type:
      message = `Invalid function return type`;
      break;
    case ZodIssueCode.invalid_date:
      message = `Invalid date`;
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue.validation === "object") {
        if ("includes" in issue.validation) {
          message = `Invalid input: must include "${issue.validation.includes}"`;
          if (typeof issue.validation.position === "number") {
            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
          }
        } else if ("startsWith" in issue.validation) {
          message = `Invalid input: must start with "${issue.validation.startsWith}"`;
        } else if ("endsWith" in issue.validation) {
          message = `Invalid input: must end with "${issue.validation.endsWith}"`;
        } else {
          util.assertNever(issue.validation);
        }
      } else if (issue.validation !== "regex") {
        message = `Invalid ${issue.validation}`;
      } else {
        message = "Invalid";
      }
      break;
    case ZodIssueCode.too_small:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "bigint")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "bigint")
        message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = `Intersection results could not be merged`;
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError;
      util.assertNever(issue);
  }
  return { message };
};
var en_default = errorMap;

// ../../node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
function getErrorMap() {
  return overrideErrorMap;
}

// ../../node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  const { data, path, errorMaps, issueData } = params;
  const fullPath = [...path, ...issueData.path || []];
  const fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0) {
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  }
  let errorMessage = "";
  const maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (const map of maps) {
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  }
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
var EMPTY_PATH = [];
function addIssueToContext(ctx, issueData) {
  const overrideMap = getErrorMap();
  const issue = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      // contextual error map is first priority
      ctx.schemaErrorMap,
      // then schema-bound map if available
      overrideMap,
      // then global override map
      overrideMap === en_default ? void 0 : en_default
      // then global default map
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue);
}
var ParseStatus = class _ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    const arrayValue = [];
    for (const s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    const syncPairs = [];
    for (const pair of pairs) {
      const key = await pair.key;
      const value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return _ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    const finalObject = {};
    for (const pair of pairs) {
      const { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
        finalObject[key.value] = value.value;
      }
    }
    return { status: status.value, value: finalObject };
  }
};
var INVALID = Object.freeze({
  status: "aborted"
});
var DIRTY = (value) => ({ status: "dirty", value });
var OK = (value) => ({ status: "valid", value });
var isAborted = (x) => x.status === "aborted";
var isDirty = (x) => x.status === "dirty";
var isValid = (x) => x.status === "valid";
var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

// ../../node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// ../../node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  constructor(parent, value, path, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path;
    this._key = key;
  }
  get path() {
    if (!this._cachedPath.length) {
      if (Array.isArray(this._key)) {
        this._cachedPath.push(...this._path, ...this._key);
      } else {
        this._cachedPath.push(...this._path, this._key);
      }
    }
    return this._cachedPath;
  }
};
var handleResult = (ctx, result) => {
  if (isValid(result)) {
    return { success: true, data: result.value };
  } else {
    if (!ctx.common.issues.length) {
      throw new Error("Validation failed but no issues detected.");
    }
    return {
      success: false,
      get error() {
        if (this._error)
          return this._error;
        const error = new ZodError(ctx.common.issues);
        this._error = error;
        return this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = (iss, ctx) => {
    const { message } = params;
    if (iss.code === "invalid_enum_value") {
      return { message: message ?? ctx.defaultError };
    }
    if (typeof ctx.data === "undefined") {
      return { message: message ?? required_error ?? ctx.defaultError };
    }
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  };
  return { errorMap: customMap, description };
}
var ZodType = class {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus(),
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    const result = this._parse(input);
    if (isAsync(result)) {
      throw new Error("Synchronous parse encountered promise.");
    }
    return result;
  }
  _parseAsync(input) {
    const result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    const result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    const ctx = {
      common: {
        issues: [],
        async: params?.async ?? false,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    const ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async) {
      try {
        const result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered")) {
          this["~standard"].async = true;
        }
        ctx.common = {
          issues: [],
          async: true
        };
      }
    }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    const result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    const ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: true
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
    const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check, message) {
    const getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    };
    return this._refinement((val, ctx) => {
      const result = check(val);
      const setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise !== "undefined" && result instanceof Promise) {
        return result.then((data) => {
          if (!data) {
            setError();
            return false;
          } else {
            return true;
          }
        });
      }
      if (!result) {
        setError();
        return false;
      } else {
        return true;
      }
    });
  }
  refinement(check, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check(val)) {
        ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
        return false;
      } else {
        return true;
      }
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync;
    this._def = def;
    this.parse = this.parse.bind(this);
    this.safeParse = this.safeParse.bind(this);
    this.parseAsync = this.parseAsync.bind(this);
    this.safeParseAsync = this.safeParseAsync.bind(this);
    this.spa = this.spa.bind(this);
    this.refine = this.refine.bind(this);
    this.refinement = this.refinement.bind(this);
    this.superRefine = this.superRefine.bind(this);
    this.optional = this.optional.bind(this);
    this.nullable = this.nullable.bind(this);
    this.nullish = this.nullish.bind(this);
    this.array = this.array.bind(this);
    this.promise = this.promise.bind(this);
    this.or = this.or.bind(this);
    this.and = this.and.bind(this);
    this.transform = this.transform.bind(this);
    this.brand = this.brand.bind(this);
    this.default = this.default.bind(this);
    this.catch = this.catch.bind(this);
    this.describe = this.describe.bind(this);
    this.pipe = this.pipe.bind(this);
    this.readonly = this.readonly.bind(this);
    this.isNullable = this.isNullable.bind(this);
    this.isOptional = this.isOptional.bind(this);
    this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform }
    });
  }
  default(def) {
    const defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    const catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    const This = this.constructor;
    return new This({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
};
var cuidRegex = /^c[^\s-]{8,}$/i;
var cuid2Regex = /^[0-9a-z]+$/;
var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
var nanoidRegex = /^[a-z0-9_-]{21}$/i;
var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
var emojiRegex;
var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
var dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = `[0-5]\\d`;
  if (args.precision) {
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  } else if (args.precision == null) {
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  }
  const secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
function isValidIP(ip, version2) {
  if ((version2 === "v4" || !version2) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version2 === "v6" || !version2) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return false;
  try {
    const [header] = jwt.split(".");
    if (!header)
      return false;
    const base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(base64));
    if (typeof decoded !== "object" || decoded === null)
      return false;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return false;
    if (!decoded.alg)
      return false;
    if (alg && decoded.alg !== alg)
      return false;
    return true;
  } catch {
    return false;
  }
}
function isValidCidr(ip, version2) {
  if ((version2 === "v4" || !version2) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version2 === "v6" || !version2) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
var ZodString = class _ZodString extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = String(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.string) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.length < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.length > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "length") {
        const tooBig = input.data.length > check.value;
        const tooSmall = input.data.length < check.value;
        if (tooBig || tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          if (tooBig) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          } else if (tooSmall) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          }
          status.dirty();
        }
      } else if (check.kind === "email") {
        if (!emailRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "emoji") {
        if (!emojiRegex) {
          emojiRegex = new RegExp(_emojiRegex, "u");
        }
        if (!emojiRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "uuid") {
        if (!uuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "nanoid") {
        if (!nanoidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid") {
        if (!cuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid2") {
        if (!cuid2Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ulid") {
        if (!ulidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "url") {
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "regex") {
        check.regex.lastIndex = 0;
        const testResult = check.regex.test(input.data);
        if (!testResult) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "trim") {
        input.data = input.data.trim();
      } else if (check.kind === "includes") {
        if (!input.data.includes(check.value, check.position)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check.value, position: check.position },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "toLowerCase") {
        input.data = input.data.toLowerCase();
      } else if (check.kind === "toUpperCase") {
        input.data = input.data.toUpperCase();
      } else if (check.kind === "startsWith") {
        if (!input.data.startsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "endsWith") {
        if (!input.data.endsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "datetime") {
        const regex = datetimeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "date") {
        const regex = dateRegex;
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "time") {
        const regex = timeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "duration") {
        if (!durationRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ip") {
        if (!isValidIP(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "jwt") {
        if (!isValidJWT(input.data, check.alg)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cidr") {
        if (!isValidCidr(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64") {
        if (!base64Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64url") {
        if (!base64urlRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check) {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: false,
        local: false,
        message: options
      });
    }
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      offset: options?.offset ?? false,
      local: options?.local ?? false,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    }
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  /**
   * Equivalent to `.min(1)`
   */
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxLength() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodString.create = (params) => {
  return new ZodString({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodString,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var ZodNumber = class _ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
    this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce) {
      input.data = Number(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.number) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "int") {
        if (!util.isInteger(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check.value) !== 0) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "finite") {
        if (!Number.isFinite(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: true,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: true,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null;
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
        return true;
      } else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return Number.isFinite(min) && Number.isFinite(max);
  }
};
ZodNumber.create = (params) => {
  return new ZodNumber({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodNumber,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodBigInt = class _ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce) {
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.bigint) {
      return this._getInvalidInput(input);
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (input.data % check.value !== BigInt(0)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    });
    return INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodBigInt.create = (params) => {
  return new ZodBigInt({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodBigInt,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
var ZodBoolean = class extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = Boolean(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.boolean) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodBoolean.create = (params) => {
  return new ZodBoolean({
    typeName: ZodFirstPartyTypeKind.ZodBoolean,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodDate = class _ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = new Date(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.date) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_date
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.getTime() < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check.message,
            inclusive: true,
            exact: false,
            minimum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.getTime() > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check.message,
            inclusive: true,
            exact: false,
            maximum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check) {
    return new _ZodDate({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max != null ? new Date(max) : null;
  }
};
ZodDate.create = (params) => {
  return new ZodDate({
    checks: [],
    coerce: params?.coerce || false,
    typeName: ZodFirstPartyTypeKind.ZodDate,
    ...processCreateParams(params)
  });
};
var ZodSymbol = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.symbol) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodSymbol.create = (params) => {
  return new ZodSymbol({
    typeName: ZodFirstPartyTypeKind.ZodSymbol,
    ...processCreateParams(params)
  });
};
var ZodUndefined = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodUndefined.create = (params) => {
  return new ZodUndefined({
    typeName: ZodFirstPartyTypeKind.ZodUndefined,
    ...processCreateParams(params)
  });
};
var ZodNull = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.null) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodNull.create = (params) => {
  return new ZodNull({
    typeName: ZodFirstPartyTypeKind.ZodNull,
    ...processCreateParams(params)
  });
};
var ZodAny = class extends ZodType {
  constructor() {
    super(...arguments);
    this._any = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodAny.create = (params) => {
  return new ZodAny({
    typeName: ZodFirstPartyTypeKind.ZodAny,
    ...processCreateParams(params)
  });
};
var ZodUnknown = class extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodUnknown.create = (params) => {
  return new ZodUnknown({
    typeName: ZodFirstPartyTypeKind.ZodUnknown,
    ...processCreateParams(params)
  });
};
var ZodNever = class extends ZodType {
  _parse(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    });
    return INVALID;
  }
};
ZodNever.create = (params) => {
  return new ZodNever({
    typeName: ZodFirstPartyTypeKind.ZodNever,
    ...processCreateParams(params)
  });
};
var ZodVoid = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodVoid.create = (params) => {
  return new ZodVoid({
    typeName: ZodFirstPartyTypeKind.ZodVoid,
    ...processCreateParams(params)
  });
};
var ZodArray = class _ZodArray extends ZodType {
  _parse(input) {
    const { ctx, status } = this._processInputParams(input);
    const def = this._def;
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (def.exactLength !== null) {
      const tooBig = ctx.data.length > def.exactLength.value;
      const tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall) {
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: true,
          exact: true,
          message: def.exactLength.message
        });
        status.dirty();
      }
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.minLength.message
        });
        status.dirty();
      }
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.maxLength.message
        });
        status.dirty();
      }
    }
    if (ctx.common.async) {
      return Promise.all([...ctx.data].map((item, i) => {
        return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      })).then((result2) => {
        return ParseStatus.mergeArray(status, result2);
      });
    }
    const result = [...ctx.data].map((item, i) => {
      return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
    });
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new _ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new _ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new _ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodArray.create = (schema, params) => {
  return new ZodArray({
    type: schema,
    minLength: null,
    maxLength: null,
    exactLength: null,
    typeName: ZodFirstPartyTypeKind.ZodArray,
    ...processCreateParams(params)
  });
};
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    const newShape = {};
    for (const key in schema.shape) {
      const fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray) {
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  } else if (schema instanceof ZodOptional) {
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodNullable) {
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodTuple) {
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  } else {
    return schema;
  }
}
var ZodObject = class _ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null;
    this.nonstrict = this.passthrough;
    this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    const shape = this._def.shape();
    const keys = util.objectKeys(shape);
    this._cached = { shape, keys };
    return this._cached;
  }
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.object) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const { status, ctx } = this._processInputParams(input);
    const { shape, keys: shapeKeys } = this._getCached();
    const extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (const key in ctx.data) {
        if (!shapeKeys.includes(key)) {
          extraKeys.push(key);
        }
      }
    }
    const pairs = [];
    for (const key of shapeKeys) {
      const keyValidator = shape[key];
      const value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      const unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough") {
        for (const key of extraKeys) {
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
        }
      } else if (unknownKeys === "strict") {
        if (extraKeys.length > 0) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          });
          status.dirty();
        }
      } else if (unknownKeys === "strip") {
      } else {
        throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
      }
    } else {
      const catchall = this._def.catchall;
      for (const key of extraKeys) {
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(
            new ParseInputLazyPath(ctx, value, ctx.path, key)
            //, ctx.child(key), value, getParsedType(value)
          ),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async) {
      return Promise.resolve().then(async () => {
        const syncPairs = [];
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => {
        return ParseStatus.mergeObjectSync(status, syncPairs);
      });
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    errorUtil.errToObj;
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue, ctx) => {
          const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  // const AugmentFactory =
  //   <Def extends ZodObjectDef>(def: Def) =>
  //   <Augmentation extends ZodRawShape>(
  //     augmentation: Augmentation
  //   ): ZodObject<
  //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
  //     Def["unknownKeys"],
  //     Def["catchall"]
  //   > => {
  //     return new ZodObject({
  //       ...def,
  //       shape: () => ({
  //         ...def.shape(),
  //         ...augmentation,
  //       }),
  //     }) as any;
  //   };
  extend(augmentation) {
    return new _ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  /**
   * Prior to zod@1.0.12 there was a bug in the
   * inferred type of merged objects. Please
   * upgrade if you are experiencing issues.
   */
  merge(merging) {
    const merged = new _ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
    return merged;
  }
  // merge<
  //   Incoming extends AnyZodObject,
  //   Augmentation extends Incoming["shape"],
  //   NewOutput extends {
  //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
  //       ? Augmentation[k]["_output"]
  //       : k extends keyof Output
  //       ? Output[k]
  //       : never;
  //   },
  //   NewInput extends {
  //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
  //       ? Augmentation[k]["_input"]
  //       : k extends keyof Input
  //       ? Input[k]
  //       : never;
  //   }
  // >(
  //   merging: Incoming
  // ): ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"],
  //   NewOutput,
  //   NewInput
  // > {
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  // merge<Incoming extends AnyZodObject>(
  //   merging: Incoming
  // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
  // ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"]
  // > {
  //   // const mergedShape = objectUtil.mergeShapes(
  //   //   this._def.shape(),
  //   //   merging._def.shape()
  //   // );
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  catchall(index) {
    return new _ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    const shape = {};
    for (const key of util.objectKeys(mask)) {
      if (mask[key] && this.shape[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    const shape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (!mask[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  /**
   * @deprecated
   */
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      const fieldSchema = this.shape[key];
      if (mask && !mask[key]) {
        newShape[key] = fieldSchema;
      } else {
        newShape[key] = fieldSchema.optional();
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (mask && !mask[key]) {
        newShape[key] = this.shape[key];
      } else {
        const fieldSchema = this.shape[key];
        let newField = fieldSchema;
        while (newField instanceof ZodOptional) {
          newField = newField._def.innerType;
        }
        newShape[key] = newField;
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strict",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.lazycreate = (shape, params) => {
  return new ZodObject({
    shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
var ZodUnion = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const options = this._def.options;
    function handleResults(results) {
      for (const result of results) {
        if (result.result.status === "valid") {
          return result.result;
        }
      }
      for (const result of results) {
        if (result.result.status === "dirty") {
          ctx.common.issues.push(...result.ctx.common.issues);
          return result.result;
        }
      }
      const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return Promise.all(options.map(async (option) => {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    } else {
      let dirty = void 0;
      const issues = [];
      for (const option of options) {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        const result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid") {
          return result;
        } else if (result.status === "dirty" && !dirty) {
          dirty = { result, ctx: childCtx };
        }
        if (childCtx.common.issues.length) {
          issues.push(childCtx.common.issues);
        }
      }
      if (dirty) {
        ctx.common.issues.push(...dirty.ctx.common.issues);
        return dirty.result;
      }
      const unionErrors = issues.map((issues2) => new ZodError(issues2));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
};
ZodUnion.create = (types, params) => {
  return new ZodUnion({
    options: types,
    typeName: ZodFirstPartyTypeKind.ZodUnion,
    ...processCreateParams(params)
  });
};
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy) {
    return getDiscriminator(type.schema);
  } else if (type instanceof ZodEffects) {
    return getDiscriminator(type.innerType());
  } else if (type instanceof ZodLiteral) {
    return [type.value];
  } else if (type instanceof ZodEnum) {
    return type.options;
  } else if (type instanceof ZodNativeEnum) {
    return util.objectValues(type.enum);
  } else if (type instanceof ZodDefault) {
    return getDiscriminator(type._def.innerType);
  } else if (type instanceof ZodUndefined) {
    return [void 0];
  } else if (type instanceof ZodNull) {
    return [null];
  } else if (type instanceof ZodOptional) {
    return [void 0, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodNullable) {
    return [null, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodBranded) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodReadonly) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodCatch) {
    return getDiscriminator(type._def.innerType);
  } else {
    return [];
  }
};
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const discriminator = this.discriminator;
    const discriminatorValue = ctx.data[discriminator];
    const option = this.optionsMap.get(discriminatorValue);
    if (!option) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    } else {
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    }
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  /**
   * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
   * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
   * have a different value for each object in the union.
   * @param discriminator the name of the discriminator property
   * @param types an array of object schemas
   * @param params
   */
  static create(discriminator, options, params) {
    const optionsMap = /* @__PURE__ */ new Map();
    for (const type of options) {
      const discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length) {
        throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      }
      for (const value of discriminatorValues) {
        if (optionsMap.has(value)) {
          throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        }
        optionsMap.set(value, type);
      }
    }
    return new _ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
};
function mergeValues(a, b) {
  const aType = getParsedType(a);
  const bType = getParsedType(b);
  if (a === b) {
    return { valid: true, data: a };
  } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    const bKeys = util.objectKeys(b);
    const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length) {
      return { valid: false };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
    return { valid: true, data: a };
  } else {
    return { valid: false };
  }
}
var ZodIntersection = class extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight)) {
        return INVALID;
      }
      const merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        });
        return INVALID;
      }
      if (isDirty(parsedLeft) || isDirty(parsedRight)) {
        status.dirty();
      }
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async) {
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    } else {
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
    }
  }
};
ZodIntersection.create = (left, right, params) => {
  return new ZodIntersection({
    left,
    right,
    typeName: ZodFirstPartyTypeKind.ZodIntersection,
    ...processCreateParams(params)
  });
};
var ZodTuple = class _ZodTuple extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (ctx.data.length < this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      return INVALID;
    }
    const rest = this._def.rest;
    if (!rest && ctx.data.length > this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      status.dirty();
    }
    const items = [...ctx.data].map((item, itemIndex) => {
      const schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async) {
      return Promise.all(items).then((results) => {
        return ParseStatus.mergeArray(status, results);
      });
    } else {
      return ParseStatus.mergeArray(status, items);
    }
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new _ZodTuple({
      ...this._def,
      rest
    });
  }
};
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas)) {
    throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
  }
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};
var ZodRecord = class _ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const pairs = [];
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    for (const key in ctx.data) {
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (ctx.common.async) {
      return ParseStatus.mergeObjectAsync(status, pairs);
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType) {
      return new _ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    }
    return new _ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
};
var ZodMap = class extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    const pairs = [...ctx.data.entries()].map(([key, value], index) => {
      return {
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
        value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
      };
    });
    if (ctx.common.async) {
      const finalMap = /* @__PURE__ */ new Map();
      return Promise.resolve().then(async () => {
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      const finalMap = /* @__PURE__ */ new Map();
      for (const pair of pairs) {
        const key = pair.key;
        const value = pair.value;
        if (key.status === "aborted" || value.status === "aborted") {
          return INVALID;
        }
        if (key.status === "dirty" || value.status === "dirty") {
          status.dirty();
        }
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
};
ZodMap.create = (keyType, valueType, params) => {
  return new ZodMap({
    valueType,
    keyType,
    typeName: ZodFirstPartyTypeKind.ZodMap,
    ...processCreateParams(params)
  });
};
var ZodSet = class _ZodSet extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.minSize.message
        });
        status.dirty();
      }
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.maxSize.message
        });
        status.dirty();
      }
    }
    const valueType = this._def.valueType;
    function finalizeSet(elements2) {
      const parsedSet = /* @__PURE__ */ new Set();
      for (const element of elements2) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async) {
      return Promise.all(elements).then((elements2) => finalizeSet(elements2));
    } else {
      return finalizeSet(elements);
    }
  }
  min(minSize, message) {
    return new _ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new _ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodSet.create = (valueType, params) => {
  return new ZodSet({
    valueType,
    minSize: null,
    maxSize: null,
    typeName: ZodFirstPartyTypeKind.ZodSet,
    ...processCreateParams(params)
  });
};
var ZodFunction = class _ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      });
      return INVALID;
    }
    function makeArgsIssue(args, error) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error
        }
      });
    }
    function makeReturnsIssue(returns, error) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error
        }
      });
    }
    const params = { errorMap: ctx.common.contextualErrorMap };
    const fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      const me = this;
      return OK(async function(...args) {
        const error = new ZodError([]);
        const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          error.addIssue(makeArgsIssue(args, e));
          throw error;
        });
        const result = await Reflect.apply(fn, this, parsedArgs);
        const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          error.addIssue(makeReturnsIssue(result, e));
          throw error;
        });
        return parsedReturns;
      });
    } else {
      const me = this;
      return OK(function(...args) {
        const parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success) {
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        }
        const result = Reflect.apply(fn, this, parsedArgs.data);
        const parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success) {
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        }
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new _ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new _ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  strictImplement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  static create(args, returns, params) {
    return new _ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
};
var ZodLazy = class extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const lazySchema = this._def.getter();
    return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
};
ZodLazy.create = (getter, params) => {
  return new ZodLazy({
    getter,
    typeName: ZodFirstPartyTypeKind.ZodLazy,
    ...processCreateParams(params)
  });
};
var ZodLiteral = class extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
};
ZodLiteral.create = (value, params) => {
  return new ZodLiteral({
    value,
    typeName: ZodFirstPartyTypeKind.ZodLiteral,
    ...processCreateParams(params)
  });
};
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}
var ZodEnum = class _ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(this._def.values);
    }
    if (!this._cache.has(input.data)) {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Values() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return _ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
};
ZodEnum.create = createZodEnum;
var ZodNativeEnum = class extends ZodType {
  _parse(input) {
    const nativeEnumValues = util.getValidEnumValues(this._def.values);
    const ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    }
    if (!this._cache.has(input.data)) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
};
ZodNativeEnum.create = (values, params) => {
  return new ZodNativeEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
    ...processCreateParams(params)
  });
};
var ZodPromise = class extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => {
      return this._def.type.parseAsync(data, {
        path: ctx.path,
        errorMap: ctx.common.contextualErrorMap
      });
    }));
  }
};
ZodPromise.create = (schema, params) => {
  return new ZodPromise({
    type: schema,
    typeName: ZodFirstPartyTypeKind.ZodPromise,
    ...processCreateParams(params)
  });
};
var ZodEffects = class extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const effect = this._def.effect || null;
    const checkCtx = {
      addIssue: (arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      },
      get path() {
        return ctx.path;
      }
    };
    checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
    if (effect.type === "preprocess") {
      const processed = effect.transform(ctx.data, checkCtx);
      if (ctx.common.async) {
        return Promise.resolve(processed).then(async (processed2) => {
          if (status.value === "aborted")
            return INVALID;
          const result = await this._def.schema._parseAsync({
            data: processed2,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      } else {
        if (status.value === "aborted")
          return INVALID;
        const result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect.type === "refinement") {
      const executeRefinement = (acc) => {
        const result = effect.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      };
      if (ctx.common.async === false) {
        const inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        executeRefinement(inner.value);
        return { status: status.value, value: inner.value };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => {
            return { status: status.value, value: inner.value };
          });
        });
      }
    }
    if (effect.type === "transform") {
      if (ctx.common.async === false) {
        const base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        const result = effect.transform(base.value, checkCtx);
        if (result instanceof Promise) {
          throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
        }
        return { status: status.value, value: result };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
      }
    }
    util.assertNever(effect);
  }
};
ZodEffects.create = (schema, effect, params) => {
  return new ZodEffects({
    schema,
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    effect,
    ...processCreateParams(params)
  });
};
ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
  return new ZodEffects({
    schema,
    effect: { type: "preprocess", transform: preprocess },
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    ...processCreateParams(params)
  });
};
var ZodOptional = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.undefined) {
      return OK(void 0);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodOptional.create = (type, params) => {
  return new ZodOptional({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodOptional,
    ...processCreateParams(params)
  });
};
var ZodNullable = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.null) {
      return OK(null);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodNullable.create = (type, params) => {
  return new ZodNullable({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodNullable,
    ...processCreateParams(params)
  });
};
var ZodDefault = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    let data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined) {
      data = this._def.defaultValue();
    }
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
};
ZodDefault.create = (type, params) => {
  return new ZodDefault({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodDefault,
    defaultValue: typeof params.default === "function" ? params.default : () => params.default,
    ...processCreateParams(params)
  });
};
var ZodCatch = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    };
    const result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result)) {
      return result.then((result2) => {
        return {
          status: "valid",
          value: result2.status === "valid" ? result2.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      });
    } else {
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
    }
  }
  removeCatch() {
    return this._def.innerType;
  }
};
ZodCatch.create = (type, params) => {
  return new ZodCatch({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodCatch,
    catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
    ...processCreateParams(params)
  });
};
var ZodNaN = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.nan) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
};
ZodNaN.create = (params) => {
  return new ZodNaN({
    typeName: ZodFirstPartyTypeKind.ZodNaN,
    ...processCreateParams(params)
  });
};
var BRAND = /* @__PURE__ */ Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
};
var ZodPipeline = class _ZodPipeline extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = async () => {
        const inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return DIRTY(inResult.value);
        } else {
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      };
      return handleAsync();
    } else {
      const inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty") {
        status.dirty();
        return {
          status: "dirty",
          value: inResult.value
        };
      } else {
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
      }
    }
  }
  static create(a, b) {
    return new _ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
};
var ZodReadonly = class extends ZodType {
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = (data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodReadonly.create = (type, params) => {
  return new ZodReadonly({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodReadonly,
    ...processCreateParams(params)
  });
};
function cleanParams(params, data) {
  const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
  const p2 = typeof p === "string" ? { message: p } : p;
  return p2;
}
function custom(check, _params = {}, fatal) {
  if (check)
    return ZodAny.create().superRefine((data, ctx) => {
      const r = check(data);
      if (r instanceof Promise) {
        return r.then((r2) => {
          if (!r2) {
            const params = cleanParams(_params, data);
            const _fatal = params.fatal ?? fatal ?? true;
            ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
          }
        });
      }
      if (!r) {
        const params = cleanParams(_params, data);
        const _fatal = params.fatal ?? fatal ?? true;
        ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
      }
      return;
    });
  return ZodAny.create();
}
var late = {
  object: ZodObject.lazycreate
};
var ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind2) {
  ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
  ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
  ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
  ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
  ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
  ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
  ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
  ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
  ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
  ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
  ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
  ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
  ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
  ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
  ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
  ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
  ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
  ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
  ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
  ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
  ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
  ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
  ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
  ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
  ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
  ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
  ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
  ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
  ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
  ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
  ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
  ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
  ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
  ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
  ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
  ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var instanceOfType = (cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params);
var stringType = ZodString.create;
var numberType = ZodNumber.create;
var nanType = ZodNaN.create;
var bigIntType = ZodBigInt.create;
var booleanType = ZodBoolean.create;
var dateType = ZodDate.create;
var symbolType = ZodSymbol.create;
var undefinedType = ZodUndefined.create;
var nullType = ZodNull.create;
var anyType = ZodAny.create;
var unknownType = ZodUnknown.create;
var neverType = ZodNever.create;
var voidType = ZodVoid.create;
var arrayType = ZodArray.create;
var objectType = ZodObject.create;
var strictObjectType = ZodObject.strictCreate;
var unionType = ZodUnion.create;
var discriminatedUnionType = ZodDiscriminatedUnion.create;
var intersectionType = ZodIntersection.create;
var tupleType = ZodTuple.create;
var recordType = ZodRecord.create;
var mapType = ZodMap.create;
var setType = ZodSet.create;
var functionType = ZodFunction.create;
var lazyType = ZodLazy.create;
var literalType = ZodLiteral.create;
var enumType = ZodEnum.create;
var nativeEnumType = ZodNativeEnum.create;
var promiseType = ZodPromise.create;
var effectsType = ZodEffects.create;
var optionalType = ZodOptional.create;
var nullableType = ZodNullable.create;
var preprocessType = ZodEffects.createWithPreprocess;
var pipelineType = ZodPipeline.create;
var ostring = () => stringType().optional();
var onumber = () => numberType().optional();
var oboolean = () => booleanType().optional();
var coerce = {
  string: ((arg) => ZodString.create({ ...arg, coerce: true })),
  number: ((arg) => ZodNumber.create({ ...arg, coerce: true })),
  boolean: ((arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  })),
  bigint: ((arg) => ZodBigInt.create({ ...arg, coerce: true })),
  date: ((arg) => ZodDate.create({ ...arg, coerce: true }))
};
var NEVER = INVALID;

// ../schema/src/zod.ts
var kebab = external_exports.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be kebab-case");
var text = (max = 400) => external_exports.string().min(1).max(max);
var isoDate = external_exports.string().regex(/^\d{4}-\d{2}-\d{2}/, "must be an ISO date");
var InspectorSchema = external_exports.object({
  summary: text(),
  dataIn: text(),
  rule: text(),
  dataOut: text(),
  onFailure: text()
}).strict();
var EdgeSchema = external_exports.object({
  id: kebab,
  from: kebab,
  to: kebab,
  label: text(80),
  order: external_exports.number().int().min(1).optional(),
  condition: text(80).optional(),
  style: external_exports.enum(["sync", "async"]).optional(),
  proof: external_exports.object({ file: external_exports.string().min(1), text: external_exports.string().min(2).max(60).regex(/^[^\r\n]*$/, "must be on one line") }).strict().optional()
}).strict();
var QuizQuestionSchema = external_exports.object({
  id: kebab,
  prompt: text(),
  options: external_exports.array(external_exports.object({ id: external_exports.string().min(1).max(8), text: text(200) }).strict()).min(3).max(4),
  answerId: external_exports.string(),
  explanation: text(),
  focusNodeIds: external_exports.array(kebab)
}).strict();
var VulnerabilitySchema = external_exports.object({
  id: kebab,
  nodeId: kebab,
  title: text(120),
  category: external_exports.enum(["auth", "access-control", "injection", "secrets", "xss", "data-exposure", "crypto", "config", "dependency", "business-logic"]),
  severity: external_exports.enum(["low", "medium", "high", "critical"]),
  confidence: external_exports.enum(["medium", "high"]),
  whatIsWrong: text(600),
  whyDangerous: text(600),
  howToFix: text(600),
  files: external_exports.array(external_exports.string())
}).strict();
var baseShape = {
  id: kebab,
  label: external_exports.string().min(1).max(32),
  icon: external_exports.enum(ICONS),
  inspector: InspectorSchema
};
var NodeSchema = external_exports.lazy(
  () => external_exports.discriminatedUnion("kind", [
    external_exports.object({ ...baseShape, kind: external_exports.literal("actor") }).strict(),
    external_exports.object({ ...baseShape, kind: external_exports.literal("module"), files: external_exports.array(external_exports.string().min(1)).min(1) }).strict(),
    external_exports.object({
      ...baseShape,
      kind: external_exports.enum(["system", "feature", "step"]),
      files: external_exports.array(external_exports.string().min(1)).min(1).optional(),
      children: external_exports.array(NodeSchema).min(2).max(9).optional(),
      edges: external_exports.array(EdgeSchema).optional(),
      quiz: external_exports.array(QuizQuestionSchema).max(5).optional()
    }).strict()
  ])
);
var FlowDocumentSchema = external_exports.object({
  $schema: external_exports.string().optional(),
  schemaVersion: external_exports.literal("1.0"),
  title: text(80),
  question: text(300),
  scope: external_exports.enum(["project", "feature"]),
  generatedAt: isoDate,
  project: external_exports.object({ name: text(80), stack: external_exports.array(external_exports.string()) }).strict(),
  // The viewer folds small parts away on a big top level, so it can hold more than the levels below it.
  children: external_exports.array(NodeSchema).min(2).max(30),
  edges: external_exports.array(EdgeSchema),
  quiz: external_exports.array(QuizQuestionSchema).min(2).max(5),
  // Left out of the map that is saved in the repo. Findings live in a private file beside it.
  vulnerabilities: external_exports.array(VulnerabilitySchema).default([]),
  notMapped: external_exports.array(external_exports.object({ name: text(120), reason: text(200) }).strict()).max(30).optional(),
  securityChecked: isoDate.optional(),
  words: external_exports.array(external_exports.object({ word: text(40), means: text(200) }).strict()).max(40).optional(),
  stories: external_exports.array(external_exports.object({
    id: kebab,
    name: text(48),
    steps: external_exports.array(external_exports.object({ at: kebab, say: text(140) }).strict()).min(3).max(10)
  }).strict()).max(4).optional()
}).strict();

// ../schema/src/checks.ts
var MAX_DEPTH = 6;
var CODE_PATTERNS = [
  [/```/, "code fence"],
  [/\)\s*=>|=>\s*[{(]|\b\w+\s*=>\s*\w+[.(+*]/, "arrow function"],
  [/\bfunction\s*\w*\s*\([^)]*\)\s*\{|\bfunction\(/, "function definition"],
  [/^\s*(export\s+)?(const|let|var)\s+[\w{[][^=\n]*=/m, "variable declaration"],
  [/^\s*import\s+(['"{*]|[\w,{}*\s]+\sfrom\s+['"])/m, "import statement"],
  [/^\s*export\s+(default\s+(function|class|async)\b|(async\s+)?function\s+\w+\s*\(|class\s+\w+\s*\{|\{|\*)/m, "export statement"],
  [/\{\s*["']?\w+["']?\s*:[^}]*\}/, "object literal"],
  [/;\s*$[\s\S]*;\s*$/m, "multiple lines ending in a semicolon"],
  [/\bif\s*\(.*(===|!==|==|!=|&&|\|\||[<>]=?).*\)|\bif\s*\(.+\)\s*(\{|return\b|throw\b)/, "if statement"],
  [/^\s*def\s+\w+\s*\(.*\)\s*(->.*)?:/m, "function definition"],
  [/\bSELECT\s+[\s\S]+?\sFROM\s+\w|\bINSERT\s+INTO\s+\w|\bUPDATE\s+\w+\s+SET\s+\w|\bDELETE\s+FROM\s+\w/, "SQL query"]
];
var DOUBTFUL_PATTERNS = [
  [/=>/, "an arrow symbol"],
  [/===|!==|&&|\|\|/, "a code operator"],
  [/\b\w+\.\w+\([^)]*\)/, "a function call"],
  [/\b(req|res|ctx|process|self|this)\.[a-z]\w*/, "a code variable"]
];
var firstMatch = (s, patterns) => patterns.find(([re]) => re.test(s))?.[1] ?? null;
var looksLikeCode = (s) => firstMatch(s, CODE_PATTERNS);
var mightBeCode = (s) => looksLikeCode(s) ? null : firstMatch(s, DOUBTFUL_PATTERNS);
function checkText(value, path, issues) {
  const hit = looksLikeCode(value);
  if (hit) {
    issues.push({ level: "error", quality: true, path, message: `looks like source code (${hit}); describe it in plain words instead` });
    return;
  }
  const maybe = mightBeCode(value);
  if (maybe) issues.push({ level: "warning", path, message: `may be source code (contains ${maybe}); if it is, describe it in plain words instead` });
}
var normalized = (s) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
var LETTER_REFERENCE = /\b(option|answer|choice)s? \(?[A-D]\b|\b(all|none|both|either) of the (above|below)\b|\bthe (first|second|third|fourth|last) (option|answer|choice)\b/i;
function checkQuiz(quiz, childIds, path, issues) {
  quiz.forEach((q, i) => {
    const p = `${path}.quiz[${i}]`;
    if (!q.options.some((o) => o.id === q.answerId))
      issues.push({ level: "error", path: `${p}.answerId`, message: `answerId "${q.answerId}" is not one of the option ids` });
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length)
      issues.push({ level: "error", path: `${p}.options`, message: "option ids must be unique" });
    const texts = q.options.map((o) => normalized(o.text));
    if (new Set(texts).size !== texts.length)
      issues.push({ level: "error", quality: true, path: `${p}.options`, message: "two options say the same thing; every option must be different" });
    if ([q.explanation, ...q.options.map((o) => o.text)].some((t) => LETTER_REFERENCE.test(t)))
      issues.push({ level: "warning", path: p, message: "refers to an option by its letter or position, but the viewer shuffles options; say what the option says instead" });
    q.focusNodeIds.forEach((id, j) => {
      if (!childIds.has(id))
        issues.push({ level: "error", path: `${p}.focusNodeIds[${j}]`, message: `"${id}" is not a node in this level` });
    });
    [q.prompt, q.explanation, ...q.options.map((o) => o.text)].forEach((t) => checkText(t, p, issues));
  });
}
function checkEdges(edges, childIds, path, issues) {
  const hasOrder = edges.some((e) => e.order !== void 0);
  edges.forEach((e, i) => {
    const p = `${path}.edges[${i}]`;
    for (const end of ["from", "to"]) {
      if (!childIds.has(e[end]))
        issues.push({ level: "error", path: `${p}.${end}`, message: `"${e[end]}" is not a node in the same level as this edge` });
    }
    if (hasOrder && e.order === void 0 && !e.condition)
      issues.push({ level: "warning", path: p, message: "edge has no order while others in this level do" });
    checkText(e.label, `${p}.label`, issues);
  });
}
function answerIsLongest(q) {
  const right = q.options.find((o) => o.id === q.answerId);
  return !!right && q.options.every((o) => o === right || o.text.length < right.text.length);
}
function checkConnected(children, edges, path, issues) {
  if (edges.length === 0) {
    if (path === "$") issues.push({ level: "error", quality: true, path: "$.edges", message: "the top level has no edges; show what its parts hand to each other" });
    return;
  }
  const touched = new Set(edges.filter((e) => e.from !== e.to).flatMap((e) => [e.from, e.to]));
  children.forEach((c, i) => {
    if (!touched.has(c.id))
      issues.push({ level: "error", quality: true, path: `${path}.children[${i}]`, message: `"${c.id}" is not connected to anything in its level; add the edge it takes part in, or move it to notMapped` });
  });
}
function checkFiller(nodes, issues) {
  const seen = /* @__PURE__ */ new Map();
  for (const { node, path } of nodes) {
    if (node.kind === "actor") continue;
    for (const field of ["summary", "rule"]) {
      const value = node.inspector[field];
      if (value.trim().split(/\s+/).length < 3)
        issues.push({ level: "warning", path: `${path}.inspector.${field}`, message: `"${value}" is too short to explain anything; say what really happens` });
      const key = `${field}:${normalized(value)}`;
      seen.set(key, [...seen.get(key) ?? [], node.id]);
    }
  }
  for (const [key, ids] of seen) {
    if (ids.length < 3) continue;
    const field = key.slice(0, key.indexOf(":"));
    issues.push({ level: "warning", path: "$", message: `${ids.length} nodes have the same ${field} (${ids.join(", ")}); describe what each one does` });
  }
}
var JARGON = ["api", "async", "authentication", "authorization", "backoff", "bcrypt", "boolean", "buffer", "cache", "callback", "cookie", "cors", "cron", "csrf", "daemon", "debounce", "deserialize", "endpoint", "environment variable", "foreign key", "graphql", "hash", "hashed", "header", "hydration", "idempotent", "json", "jwt", "middleware", "migration", "mutex", "namespace", "null", "oauth", "orm", "parse", "payload", "polling", "promise", "proxy", "queue", "regex", "rpc", "salt", "schema", "sdk", "serialize", "session", "singleton", "ssr", "stream", "token", "transaction", "webhook", "websocket"];
var escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function wordFinder(words) {
  if (!words.length) return null;
  const list = [...words].sort((a, b) => b.length - a.length).map(escaped).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(${list})(?:e?s)?(?![\\p{L}\\p{N}])`, "giu");
}
function checkWords(doc, nodes, issues) {
  const words = doc.words ?? [], known = new Set(words.map((w) => normalized(w.word)));
  words.forEach((w, i) => checkText(w.means, `$.words[${i}].means`, issues));
  if (known.size !== words.length) issues.push({ level: "error", quality: true, path: "$.words", message: "the same word is explained twice" });
  const finder = wordFinder([...JARGON, ...words.map((w) => w.word)]), missing = /* @__PURE__ */ new Set();
  for (const { node } of nodes) for (const text2 of Object.values(node.inspector))
    for (const hit of text2.matchAll(finder)) {
      const word = hit[1].toLowerCase();
      if (!known.has(word)) missing.add(word);
    }
  if (missing.size) issues.push({ level: "warning", path: "$.words", message: `a beginner may not know: ${[...missing].sort().join(", ")}. Use a plainer word, or explain it in "words"` });
}
function checkStories(doc, claim, issues) {
  const top = new Set(doc.children.map((c) => c.id));
  doc.stories?.forEach((s, i) => {
    const path = `$.stories[${i}]`, been = /* @__PURE__ */ new Set();
    claim(s.id, path);
    checkText(s.name, `${path}.name`, issues);
    s.steps.forEach(({ at, say }, j) => {
      const p = `${path}.steps[${j}]`;
      checkText(say, `${p}.say`, issues);
      if (!top.has(at)) issues.push({ level: "error", quality: true, path: `${p}.at`, message: `"${at}" is not a top-level part` });
      else if (j && at === s.steps[j - 1].at) issues.push({ level: "error", quality: true, path: `${p}.at`, message: `the story is already at "${at}"; put both sentences in one step` });
      else if (j && doc.edges.length && !doc.edges.some((e) => e.from === at && been.has(e.to) || e.to === at && been.has(e.from)))
        issues.push({ level: "error", quality: true, path: `${p}.at`, message: `no arrow joins "${at}" to a part this story has been at; follow the arrows, or add the missing one` });
      been.add(at);
    });
  });
}
function crossCheck(doc) {
  const issues = [];
  const seen = /* @__PURE__ */ new Map();
  const nodeIds = /* @__PURE__ */ new Set();
  const allNodes2 = [], allEdges2 = [];
  const claim = (id, path) => {
    const prev = seen.get(id);
    if (prev) issues.push({ level: "error", path, message: `duplicate id "${id}" (also used at ${prev})` });
    else seen.set(id, path);
  };
  const walkScope = (scope, path, depth) => {
    const children = scope.children ?? [];
    const childIds = new Set(children.map((c) => c.id));
    if (depth > MAX_DEPTH)
      issues.push({ level: "error", path, message: `tree is deeper than ${MAX_DEPTH} levels; group nodes more coarsely` });
    checkEdges(scope.edges ?? [], childIds, path, issues);
    allEdges2.push(...scope.edges ?? []);
    checkConnected(children, scope.edges ?? [], path, issues);
    checkQuiz(scope.quiz ?? [], childIds, path, issues);
    (scope.edges ?? []).forEach((e, i) => claim(e.id, `${path}.edges[${i}]`));
    (scope.quiz ?? []).forEach((q, i) => claim(q.id, `${path}.quiz[${i}]`));
    children.forEach((n, i) => {
      const p = `${path}.children[${i}]`;
      claim(n.id, p);
      nodeIds.add(n.id);
      allNodes2.push({ node: n, path: p });
      Object.values(n.inspector).forEach((t) => checkText(t, `${p}.inspector`, issues));
      checkText(n.label, `${p}.label`, issues);
      if (n.kind === "module" || n.kind === "actor") return;
      if (!n.children && !n.files)
        issues.push({ level: "warning", path: p, message: `"${n.id}" has nothing inside and names no files, so nobody can tell when it is out of date; add the files it stands for` });
      if (n.children) {
        if (!n.edges || n.edges.length === 0)
          issues.push({ level: "error", path: p, message: `"${n.id}" has children but no edges between them` });
        if (!n.quiz || n.quiz.length < 2)
          issues.push({ level: "error", path: p, message: `"${n.id}" has children, so it needs at least 2 quiz questions for its level` });
        walkScope(n, p, depth + 1);
      }
    });
  };
  walkScope(doc, "$", 1);
  checkFiller(allNodes2, issues);
  checkWords(doc, allNodes2, issues);
  checkStories(doc, claim, issues);
  const unproven = allEdges2.filter((e) => !e.proof).map((e) => e.id);
  if (unproven.length) issues.push({ level: "warning", path: "$.edges", message: `${unproven.length} of ${allEdges2.length} arrows have no proof (${unproven.join(", ")}); give the file where each handoff happens and a name to look for in it` });
  doc.vulnerabilities.forEach((v, i) => {
    const p = `$.vulnerabilities[${i}]`;
    claim(v.id, p);
    if (!nodeIds.has(v.nodeId))
      issues.push({ level: "error", path: `${p}.nodeId`, message: `"${v.nodeId}" is not a node in the tree` });
    [v.title, v.whatIsWrong, v.whyDangerous, v.howToFix].forEach((t) => checkText(t, p, issues));
  });
  const questions = [];
  const collect2 = (scope) => {
    questions.push(...scope.quiz ?? []);
    (scope.children ?? []).forEach((c) => {
      if (c.kind !== "module" && c.kind !== "actor") collect2(c);
    });
  };
  collect2(doc);
  const longest = questions.filter(answerIsLongest);
  if (questions.length >= 6 && longest.length / questions.length > 0.5)
    issues.push({ level: "warning", path: "$.quiz", message: `the right answer is the longest option in ${longest.length} of ${questions.length} questions, so the quiz can be passed by picking the longest; make the wrong options as long and detailed as the right one (${longest.map((q) => q.id).join(", ")})` });
  (doc.notMapped ?? []).forEach((m, i) => {
    checkText(m.name, `$.notMapped[${i}].name`, issues);
    checkText(m.reason, `$.notMapped[${i}].reason`, issues);
  });
  return issues;
}

// ../schema/src/validate.ts
function validateFlow(input) {
  const parsed = FlowDocumentSchema.safeParse(input);
  if (!parsed.success) {
    const issues2 = parsed.error.issues.map((i) => ({
      level: "error",
      path: "$" + i.path.map((p) => typeof p === "number" ? `[${p}]` : `.${p}`).join(""),
      message: i.message
    }));
    return { ok: false, viewable: false, issues: issues2 };
  }
  const issues = crossCheck(parsed.data);
  const errors = issues.filter((i) => i.level === "error");
  return { ok: errors.length === 0, viewable: errors.every((i) => i.quality), doc: parsed.data, issues };
}

// src/status.ts
function readMade(root) {
  const made = readJson(paths(root).files);
  return made && typeof made.parts === "object" && typeof made.others === "object" ? made : null;
}
var listOthers = (made) => Object.entries(made.others).flatMap(([dir, names]) => names.map((n) => posix2.join(dir, n)));
function coveredBy(doc) {
  const named = new Set(allNodes(doc).flatMap(filesOf).map(tidy));
  return (path) => {
    for (let p = path; p !== "."; p = posix2.dirname(p)) if (named.has(p)) return true;
    return named.has(".");
  };
}
function getStatus(root, doc) {
  const made = readMade(root);
  if (!made) return null;
  const cache = /* @__PURE__ */ new Map();
  const now = (file) => {
    if (!cache.has(file)) cache.set(file, fingerprint(root, file));
    return cache.get(file);
  };
  const parts = allNodes(doc).flatMap((node) => {
    const before = made.parts[node.id] ?? {}, files = filesOf(node);
    const gone = files.filter((f) => now(f) === null && before[f] !== "missing");
    const changed = files.filter((f) => now(f) !== null && now(f) !== before[f]);
    return gone.length + changed.length ? [{ id: node.id, label: node.label, changed, gone }] : [];
  });
  const covered = coveredBy(doc), known = new Set(listOthers(made));
  return {
    parts,
    newFiles: sourceFiles(root).filter((f) => !known.has(f) && !covered(f) && now(f) !== null),
    findings: readFindings(root).filter((f) => Object.entries(f.seen ?? {}).some(([file, was]) => (now(file) ?? "missing") !== was)).map((f) => f.id),
    arrows: allEdges(doc).filter((e) => e.proof && !mentions(root, e.proof.file, e.proof.text)).map((e) => e.id)
  };
}
var count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
var isCurrent = (s) => !s.parts.length && !s.newFiles.length;
function headline(s) {
  const said = [s.parts.length && `${count(s.parts.length, "part")} out of date`, s.newFiles.length && `${count(s.newFiles.length, "new file")} not on the map`].filter(Boolean);
  return said.length ? said.join(", ") : "Up to date";
}
function describe(s, most = Infinity) {
  const list = (names, more = 20) => names.slice(0, more).join(", ") + (names.length > more ? ` and ${names.length - more} more` : "");
  const lines = s.parts.slice(0, most).map((p) => `- ${p.id} (${p.label}): ${[p.changed.length && `${list(p.changed)} changed`, p.gone.length && `${list(p.gone)} no longer exists`].filter(Boolean).join("; ")}`);
  if (s.parts.length > most) lines.push(`- and ${s.parts.length - most} more`);
  if (s.newFiles.length) lines.push(`- new files that no part covers: ${list(s.newFiles)}`);
  if (s.arrows.length) lines.push(`- arrows whose proof is no longer in the code: ${list(s.arrows)}`);
  return lines.join("\n");
}
function readSaved(root) {
  const json = readJson(paths(root).map);
  if (json === void 0) return { problem: `cannot read ${paths(root).map}. If git left conflict marks in the flowlens folder, keep one side of every file in it, then run flowlens status` };
  const r = validateFlow(json);
  return r.doc && r.viewable ? { doc: r.doc } : { problem: `${paths(root).map} is not valid. Run flowlens validate to see why` };
}
function runStatus(root, asJson) {
  const saved = readSaved(root);
  if ("problem" in saved) return { code: 1, output: `error ${saved.problem}` };
  const status = getStatus(root, saved.doc);
  if (!status) return { code: 1, output: `error ${paths(root).files} is missing or broken, so there is nothing to compare the code with. Bring it back from git, or make a new map` };
  if (asJson) return { code: 0, output: JSON.stringify(status, null, 2) };
  const old = status.findings.length ? `
${count(status.findings.length, "security finding")} may be out of date: ${status.findings.join(", ")}` : "";
  return { code: 0, output: `${headline(status)}.${isCurrent(status) && !status.arrows.length ? "" : `
${describe(status)}`}${old}` };
}

// src/hook.ts
var WHEN = ["each-reply", "on-commit", "off"];
var readWhen = (root) => {
  const set = readJson(paths(root).settings)?.update;
  return set && WHEN.includes(set) ? set : "each-reply";
};
function runAuto(root, when) {
  if (when === void 0) return { code: 0, output: `The map is updated: ${readWhen(root)}. Choose from ${WHEN.join(", ")}.` };
  if (!WHEN.includes(when)) return { code: 1, output: `error "${when}" is not a choice. Use ${WHEN.join(", ")}.` };
  writeJson(paths(root).settings, { update: when });
  return { code: 0, output: { "each-reply": "Claude will update the map after a reply that changes mapped code.", "on-commit": "Claude will update the map once changed code has been committed.", off: "Claude will only update the map when asked." }[when] };
}
var MOST = 6;
function committedOnly(root, s) {
  let dirty;
  try {
    const top = execFileSync2("git", ["rev-parse", "--show-prefix"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    dirty = new Set(execFileSync2("git", ["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames", "."], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean).map((l) => l.slice(3)).map((p) => p.startsWith(top) ? p.slice(top.length) : p));
  } catch {
    return { parts: [], newFiles: [], findings: [], arrows: [] };
  }
  const inFolder = (f) => dirty.has(f) || [...dirty].some((d) => d.startsWith(`${f}/`));
  return { ...s, parts: s.parts.filter((p) => ![...p.changed, ...p.gone].some(inFolder)), newFiles: s.newFiles.filter((f) => !dirty.has(f)) };
}
function runHook(stdin) {
  let event;
  try {
    event = JSON.parse(stdin);
  } catch {
    return "";
  }
  if (!event || event.stop_hook_active || event.permission_mode === "plan") return "";
  const root = findProject(event.cwd ?? process.cwd());
  if (!root) return "";
  const when = readWhen(root), saved = when === "off" ? null : readSaved(root);
  if (!saved || "problem" in saved) return "";
  let status = getStatus(root, saved.doc);
  if (status && when === "on-commit") status = committedOnly(root, status);
  if (!status || isCurrent(status)) return "";
  const files = [.../* @__PURE__ */ new Set([...status.parts.flatMap((p) => [...p.changed, ...p.gone]), ...status.newFiles])].sort();
  const state = createHash2("sha256").update(files.map((f) => `${f}:${fingerprint(root, f)}`).join("\n")).digest("hex").slice(0, 12);
  if (readJson(paths(root).asked)?.state === state) return "";
  writeFile(paths(root).ignore, "*\n");
  writeJson(paths(root).asked, { state });
  const big = status.parts.length > MOST || status.newFiles.length > MOST * 3;
  const say = big ? `The flowlens map of this project is behind the code: ${status.parts.length} parts are out of date and ${status.newFiles.length} new files are not on it. That is a lot at once, so do not update it now. Tell the user in one sentence, and that they can type /flowlens:update when they want it done.` : `The code behind the flowlens map of this project changed:
${describe(status)}
Bring the map up to date now with the flowlens:update skill. Then finish with one short sentence saying what changed on the map. Do not repeat your last answer.`;
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "Stop", additionalContext: say } });
}

// src/patch.ts
import { readFileSync as readFileSync6 } from "fs";

// src/changes.ts
var byId = (items) => new Map(items.map((i) => [i.id, i]));
var questionsOf = (doc) => [...doc.quiz, ...allNodes(doc).flatMap((n) => n.kind === "module" || n.kind === "actor" ? [] : n.quiz ?? [])];
function rewritten(a, b) {
  const fields = [
    ["label", a.label, b.label],
    ...["summary", "dataIn", "rule", "dataOut", "onFailure"].map((f) => [f, a.inspector[f], b.inspector[f]]),
    ["files", filesOf(a).join(", "), filesOf(b).join(", ")]
  ];
  return fields.filter(([, x, y]) => x !== y).map(([field, before, after]) => ({ field, before, after }));
}
function compare(before, after) {
  const was = byId(allNodes(before)), is = byId(allNodes(after)), arrowsWere = byId(allEdges(before)), arrowsAre = byId(allEdges(after)), asked = byId(questionsOf(before));
  const parts = [
    ...[...is.values()].flatMap((n) => {
      const old = was.get(n.id), texts = old ? rewritten(old, n) : [];
      return !old ? [{ id: n.id, label: n.label, what: "new", texts }] : texts.length ? [{ id: n.id, label: n.label, what: "changed", texts }] : [];
    }),
    ...[...was.values()].filter((n) => !is.has(n.id)).map((n) => ({ id: n.id, label: n.label, what: "removed", texts: [] }))
  ];
  const inWords = (e, nodes) => `${e.label}, from ${nodes.get(e.from)?.label ?? e.from} to ${nodes.get(e.to)?.label ?? e.to}`;
  const same = (a, b) => !!b && a.from === b.from && a.to === b.to && a.label === b.label;
  const arrows = [
    ...[...arrowsAre.values()].filter((e) => !same(e, arrowsWere.get(e.id))).map((e) => ({ what: "new", text: inWords(e, is) })),
    ...[...arrowsWere.values()].filter((e) => !same(e, arrowsAre.get(e.id))).map((e) => ({ what: "removed", text: inWords(e, was) }))
  ];
  const questions = questionsOf(after).filter((q) => JSON.stringify(q) !== JSON.stringify(asked.get(q.id))).map((q) => q.id);
  return parts.length || arrows.length || questions.length ? { parts, arrows, questions } : null;
}
function recordChanges(root, before, after, say) {
  const changes = compare(before, after);
  if (!changes) return;
  writeFile(paths(root).ignore, "*\n");
  writeJson(paths(root).changes, { date: today(), ...say && { say }, ...changes });
}
function readChanges(root) {
  const saved = readJson(paths(root).changes);
  return saved && Array.isArray(saved.parts) && Array.isArray(saved.arrows) && Array.isArray(saved.questions) ? saved : null;
}

// src/save.ts
import { execFileSync as execFileSync3 } from "child_process";
import { readFileSync as readFileSync5, rmSync } from "fs";
import { posix as posix3, relative as relative2 } from "path";

// ../viewer/src/icons/shapes.ts
var ICON_SHAPES = {
  user: '<circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />',
  screen: '<rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" />',
  api: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" />',
  service: '<rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="18" height="6" rx="1.5" /><path d="M7 7h.01M7 17h.01" />',
  "ai-model": '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" />',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />',
  storage: '<path d="M3 8l2-4h14l2 4v11a1 1 0 01-1 1H4a1 1 0 01-1-1z" /><path d="M3 8h18M10 12h4" />',
  auth: '<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" />',
  "external-api": '<path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />',
  "file-module": '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5" />',
  decision: '<path d="M12 3l9 9-9 9-9-9z" />',
  webhook: '<circle cx="7" cy="17" r="3" /><circle cx="17" cy="17" r="3" /><circle cx="12" cy="6" r="3" /><path d="M12 9l-4 5M10 17h4M14 9l3 5" />',
  queue: '<rect x="3" y="7" width="5" height="10" rx="1" /><rect x="10" y="7" width="5" height="10" rx="1" /><path d="M18 9l3 3-3 3" />',
  job: '<circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" />',
  config: '<circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />'
};

// ../viewer/src/map/geometry.ts
var TAU = Math.PI * 2;
var rad = (deg) => (deg - 90) * Math.PI / 180;
var onCircle = (r, deg) => ({ x: Math.cos(rad(deg)) * r, y: Math.sin(rad(deg)) * r });
var distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
var xy = (p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
var arc = (r, from, to) => `M${xy(onCircle(r, from))}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${xy(onCircle(r, to))}`;
var dialMarks = (r, count2, length, every, long) => Array.from({ length: count2 }, (_, i) => {
  const deg = i * 360 / count2;
  return `M${xy(onCircle(r, deg))}L${xy(onCircle(r - (i % every ? length : long), deg))}`;
}).join("");
function segments(r, count2) {
  if (count2 < 2) return [];
  const gap = Math.min(9, 80 / count2);
  return Array.from({ length: count2 }, (_, i) => arc(r, i * 360 / count2 + gap / 2, (i + 1) * 360 / count2 - gap / 2));
}
function arrowHead(a, b, length, halfWidth) {
  const l = distance(a, b) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
  const back = { x: b.x - ux * length, y: b.y - uy * length };
  return `M${xy(b)}L${xy({ x: back.x - uy * halfWidth, y: back.y + ux * halfWidth })}L${xy({ x: back.x + uy * halfWidth, y: back.y - ux * halfWidth })}Z`;
}

// ../viewer/src/map/layout.ts
var FOLD_ABOVE = 14;
var RING_PART = 38;
var isFold = (id) => id.startsWith("more:");
function graphOf(nodes, edges) {
  const degree = {}, near = {};
  nodes.forEach((n) => {
    degree[n.id] = 0;
    near[n.id] = /* @__PURE__ */ new Set();
  });
  edges.forEach((e) => {
    if (e.from === e.to) return;
    degree[e.from]++;
    degree[e.to]++;
    near[e.from].add(e.to);
    near[e.to].add(e.from);
  });
  return { nodes, edges, degree, near, ranked: [...nodes].sort((a, b) => degree[b.id] - degree[a.id]) };
}
function layoutMap(nodes, edges) {
  const g = graphOf(nodes, edges);
  return nodes.length > FOLD_ABOVE ? layoutLarge(g) : layoutRings(g);
}
function layoutRings(g) {
  const most = g.degree[g.ranked[0].id], busiest = g.ranked.filter((n) => g.degree[n.id] >= Math.max(1, most - 1)).slice(0, 4);
  return (busiest.length ? busiest : g.ranked.slice(0, 1)).map((n) => ringsAround(g, n.id)).sort((a, b) => a.cost - b.cost)[0].layout;
}
function ringsAround(g, hub) {
  const kids = { [hub]: [] }, level = { [hub]: 0 }, queue = [hub];
  for (const id of queue)
    [...g.near[id]].sort((a, b) => g.degree[b] - g.degree[a]).forEach((next) => {
      if (level[next] !== void 0) return;
      level[next] = level[id] + 1;
      kids[id].push(next);
      kids[next] = [];
      queue.push(next);
    });
  g.nodes.forEach((n) => {
    if (level[n.id] === void 0) {
      level[n.id] = 1;
      kids[hub].push(n.id);
      kids[n.id] = [];
    }
  });
  const leaves = (id) => kids[id].length ? kids[id].reduce((s, k) => s + leaves(k), 0) : 1;
  const weight = (id) => leaves(id) ** 0.8, angle = {};
  const spread = (id, from, to) => {
    angle[id] = (from + to) / 2;
    const all = kids[id].reduce((s, k) => s + weight(k), 0);
    let at = from;
    kids[id].forEach((k) => {
      const end = at + (to - from) * weight(k) / all;
      spread(k, at, end);
      at = end;
    });
  };
  spread(hub, 0, 360);
  const first = g.nodes.find((n) => n.kind === "actor" && n.id !== hub) ?? g.nodes.find((n) => n.id !== hub);
  const turn = first ? 270 - angle[first.id] : 0;
  const depth = Math.max(...Object.values(level)), pad = 92, radius = [0];
  for (let i = 1; i <= depth; i++) {
    const seats2 = g.nodes.filter((n) => level[n.id] === i).length;
    const step = depth < 3 ? 176 : seats2 < 3 && i > 1 ? 112 : 146;
    radius[i] = Math.max(radius[i - 1] + step, seats2 * 150 / TAU);
  }
  const orbits = radius.slice(1);
  const seats = g.nodes.filter((n) => n.id !== hub).map((n) => ({ id: n.id, r: radius[level[n.id]], deg: angle[n.id] + turn }));
  const tangled = untangle(seats, hub, g.edges, first?.id);
  const layout = {
    hub,
    folds: [],
    bends: usualBends(g.edges, hub),
    size: RING_PART,
    orbits,
    ring: radius[depth] + pad,
    discs: [...orbits.map((r) => r + pad).reverse(), pad],
    places: { [hub]: { x: 0, y: 0 }, ...Object.fromEntries(seats.map((s) => [s.id, onCircle(s.r, s.deg)])) }
  };
  return { layout, cost: tangled + depth * 6 - g.degree[hub] };
}
function untangle(seats, hub, edges, fixed) {
  const lines = edges.filter((e) => e.from !== e.to), bends = usualBends(edges, hub), tidy2 = seats.map((s) => s.deg);
  const cost = () => {
    const at = { [hub]: { x: 0, y: 0 } };
    seats.forEach((s) => {
      at[s.id] = onCircle(s.r, s.deg);
    });
    const all = Object.entries(at);
    let c = 0;
    seats.forEach((s, i) => {
      c += Math.abs(s.deg - tidy2[i]) * 0.02;
    });
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) c += Math.max(0, 140 - distance(all[i][1], all[j][1])) * 0.5;
    const drawn = lines.map((e) => drawLine(at[e.from], at[e.to], { startGap: RING_PART, endGap: RING_PART, ...bends[e.id] }).points.filter((_, i) => i % 3 === 0));
    lines.forEach((e, i) => all.forEach(([id, p]) => {
      if (id === e.from || id === e.to) return;
      const gap = Math.min(...drawn[i].map((q) => distance(p, q)));
      if (gap < RING_PART + 16) c += 40 + (RING_PART + 16 - gap) * 0.2;
    }));
    for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) if (cross(drawn[i], drawn[j])) c += 3;
    return c;
  };
  let best = cost();
  const keepIfBetter = (undo) => {
    const c = cost();
    if (c < best - 1e-6) {
      best = c;
      return true;
    }
    undo();
    return false;
  };
  for (let round = 0, better = true; better && round < 8; round++) {
    better = false;
    seats.forEach((s, i) => {
      if (s.id === fixed) return;
      for (const by of [-150, -100, -60, -35, -20, -10, 10, 20, 35, 60, 100, 150, 180]) {
        const was = s.deg;
        s.deg += by;
        if (keepIfBetter(() => {
          s.deg = was;
        })) better = true;
      }
      seats.slice(i + 1).forEach((o) => {
        if (o.id === fixed) return;
        const a = s.deg, b = o.deg;
        s.deg = b;
        o.deg = a;
        if (keepIfBetter(() => {
          s.deg = a;
          o.deg = b;
        })) better = true;
      });
    });
  }
  return best;
}
function cross(a, b) {
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const [p, q, r, s] = [a[i - 1], a[i], b[j - 1], b[j]];
    if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return true;
  }
  return false;
}
function layoutLarge(g) {
  const { degree, near } = g, hub = g.ranked[0].id, others = g.ranked.filter((n) => n.id !== hub);
  const mains = others.filter((n) => n.kind === "actor" && n.icon === "user" || degree[n.id] >= 4);
  for (const n of others) if (mains.length < 7 && !mains.includes(n) && degree[n.id] >= 3) mains.push(n);
  for (const n of others) if (mains.length < 4 && !mains.includes(n)) mains.push(n);
  const home = Object.fromEntries(mains.map((n) => [n.id, n.id]));
  let left = others.filter((n) => !home[n.id]);
  while (left.length) {
    const found = left.flatMap((n) => {
      const via = [...near[n.id]].filter((q) => q !== hub && home[q]).map((q) => home[q]).sort((a, b) => degree[a] - degree[b])[0];
      return via ? [[n.id, via]] : [];
    });
    if (!found.length) break;
    found.forEach(([id, main2]) => {
      home[id] = main2;
    });
    left = left.filter((n) => !home[n.id]);
  }
  let groups = mains.map((m) => ({ main: m.id, parts: others.filter((n) => n.id !== m.id && home[n.id] === m.id).map((n) => n.id) }));
  left.splice(0, Math.max(0, 10 - groups.length)).forEach((n) => groups.push({ main: n.id, parts: [] }));
  left.forEach((n) => {
    [...groups].sort((a, b) => a.parts.length - b.parts.length)[0].parts.push(n.id);
  });
  groups = seatNeighboursTogether(groups, g.edges);
  const byId2 = new Map(g.nodes.map((n) => [n.id, n]));
  const first = Math.max(0, groups.findIndex((x) => byId2.get(x.main).icon === "user"));
  groups = [...groups.slice(first), ...groups.slice(0, first)];
  const width = groups.map((x) => 1.5 + x.parts.length * 0.42), sum = width.reduce((a, b) => a + b, 0);
  const places = { [hub]: { x: 0, y: 0 } }, angle = {}, folds = [];
  let at = 270 - width[0] / sum * 180;
  groups.forEach((x, i) => {
    const span = 360 * width[i] / sum, middle = at + span / 2, off = x.parts.length === 1 ? 9 : 0;
    at += span;
    angle[x.main] = middle - off;
    places[x.main] = onCircle(258, middle - off);
    if (!x.parts.length) return;
    const lean = (id) => [...near[id]].reduce((s, q) => angle[q] === void 0 ? s : s + ((angle[q] - middle + 540) % 360 - 180), 0);
    const parts = [...x.parts].sort((a, b) => lean(a) - lean(b)), step = span / parts.length;
    parts.forEach((id, j) => {
      angle[id] = middle - span / 2 + step * (j + 0.5) + off;
      places[id] = onCircle(parts.length < 2 || j % 2 ? 376 : 448, angle[id]);
    });
    if (parts.length > 1) folds.push({ id: `more:${x.main}`, main: x.main, parts, ...onCircle(366, middle) });
  });
  return { hub, places, folds, bends: clearBends(g.edges, hub, places), size: 24, ring: 500, orbits: [258, 376, 448], discs: [500, 317, 118] };
}
function clearBends(edges, hub, places) {
  const all = Object.entries(places), usual = usualBends(edges, hub);
  return Object.fromEntries(edges.map((e) => {
    const { turn } = usual[e.id], pulls = e.from === hub || e.to === hub ? [0] : [0.2, 0.1, 0.35, 0.5, 0.7, -0.15, -0.3];
    const ways = [...pulls.map((pull) => ({ pull, turn })), ...[1, -1, 1.6, -1.6].map((by) => ({ pull: 0, turn: turn + by }))];
    const hits = (bend) => {
      const { points } = drawLine(places[e.from], places[e.to], { startGap: 30, endGap: 30, ...bend });
      return all.filter(([id, p]) => id !== e.from && id !== e.to && points.some((q) => distance(p, q) < 38)).length;
    };
    return [e.id, ways.map((bend) => ({ bend, hits: hits(bend) })).sort((a, b) => a.hits - b.hits)[0].bend];
  }));
}
function seatNeighboursTogether(groups, edges) {
  const groupOf = {}, talk = groups.map(() => groups.map(() => 0)), n = groups.length;
  groups.forEach((x, i) => [x.main, ...x.parts].forEach((id) => {
    groupOf[id] = i;
  }));
  edges.forEach((e) => {
    const a = groupOf[e.from], b = groupOf[e.to];
    if (a !== void 0 && b !== void 0 && a !== b) {
      talk[a][b]++;
      talk[b][a]++;
    }
  });
  const cost = (order2) => {
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) c += talk[order2[i]][order2[j]] * Math.min(j - i, n - j + i) ** 1.5;
    return c;
  };
  let order = groups.map((_, i) => i), best = cost(order);
  for (let better = true; better; ) {
    better = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const next = [...order];
      [next[i], next[j]] = [next[j], next[i]];
      const c = cost(next);
      if (c < best - 1e-9) {
        order = next;
        best = c;
        better = true;
      }
    }
  }
  return order.map((i) => groups[i]);
}
function usualBends(edges, hub) {
  const seen = {};
  return Object.fromEntries(edges.map((e) => {
    const pair = [e.from, e.to].sort().join(" "), turn = seen[pair] = (seen[pair] ?? -1) + 1;
    return [e.id, { turn, pull: e.from === hub || e.to === hub ? 0 : 0.34 }];
  }));
}
function drawLine(a, b, o) {
  if (a.x === b.x && a.y === b.y) return drawLoop(a, o.startGap);
  const pull = o.pull * Math.min(1, Math.max(0, (distance(a, b) - 60) / 180)), bend = o.turn ? 0.2 * o.turn : o.pull ? 0 : 0.08;
  const c = {
    x: (a.x + b.x) / 2 * (1 - pull) - (b.y - a.y) * bend,
    y: (a.y + b.y) / 2 * (1 - pull) + (b.x - a.x) * bend
  };
  const cut = (p, gap) => {
    const l = distance(p, c) || 1;
    return { x: p.x + (c.x - p.x) / l * gap, y: p.y + (c.y - p.y) / l * gap };
  };
  const s = cut(a, o.startGap), t = cut(b, o.endGap);
  const points = Array.from({ length: 25 }, (_, i) => {
    const q = i / 24, u = 1 - q;
    return { x: u * u * s.x + 2 * q * u * c.x + q * q * t.x, y: u * u * s.y + 2 * q * u * c.y + q * q * t.y };
  });
  return { path: `M${xy(s)}Q${xy(c)} ${xy(t)}`, points };
}
function drawLoop(p, gap) {
  const s = { x: p.x + gap * 0.5, y: p.y - gap * 0.87 }, t = { x: p.x + gap * 0.98, y: p.y + gap * 0.17 };
  const c1 = { x: p.x + gap * 1.1, y: p.y - gap * 2.1 }, c2 = { x: p.x + gap * 2.4, y: p.y - gap * 0.4 };
  const points = Array.from({ length: 25 }, (_, i) => {
    const q = i / 24, u = 1 - q, k = [u ** 3, 3 * u * u * q, 3 * u * q * q, q ** 3];
    return { x: k[0] * s.x + k[1] * c1.x + k[2] * c2.x + k[3] * t.x, y: k[0] * s.y + k[1] * c1.y + k[2] * c2.y + k[3] * t.y };
  });
  return { path: `M${xy(s)}C${xy(c1)} ${xy(c2)} ${xy(t)}`, points };
}

// ../viewer/src/map/text.ts
function wrap(text2, max) {
  const lines = [];
  for (const word of text2.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== void 0 && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

// ../viewer/src/picture.ts
var overlap = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
var escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
var n1 = (n) => n.toFixed(1);
var FONT = 15;
var LINE = 18;
function drawPicture(nodes, edges, title) {
  const layout = layoutMap(nodes, edges), { hub, places, folds, size } = layout, big = nodes.length > FOLD_ABOVE;
  const ring = big ? layout.ring - 45 : layout.ring, discs = layout.discs.map((r) => Math.min(r, ring));
  const rim = Math.max(24, ring * 0.07), half = ring + rim + 28;
  const foldOf = new Map(folds.flatMap((f) => f.parts.map((id) => [id, f])));
  const seat = (id) => foldOf.get(id)?.id ?? id;
  const at = (id) => folds.find((f) => f.id === id) ?? places[id];
  const scale = (id) => id === hub ? big ? 1.6 : 1 : big ? 1.24 : 1, radius = (id) => isFold(id) ? 17 : size * scale(id);
  const drawn = /* @__PURE__ */ new Set(), points = [];
  const lines = edges.flatMap((e) => {
    const from = seat(e.from), to = seat(e.to), key = `${from}>${to}`;
    if ((isFold(from) || isFold(to)) && (from === to || drawn.has(key))) return [];
    drawn.add(key);
    const l = drawLine(at(from), at(to), { startGap: radius(from) + 6, endGap: radius(to) + 6, ...layout.bends[e.id] });
    points.push(...l.points);
    const long = l.points.reduce((sum, p, i) => sum + (i ? distance(l.points[i - 1], p) : 0), 0), seconds = Math.max(1.5, long / 44);
    return [`<path class="wire" d="${l.path}"${e.style === "async" ? ' stroke-dasharray="4 5"' : ""}/><path class="tip" d="${arrowHead(l.points[21], l.points[24], 8, 4)}"/><circle class="run" r="${big ? 3 : 4}"><animateMotion dur="${n1(seconds)}s" repeatCount="indefinite" path="${l.path}"/></circle>`];
  });
  const shown = nodes.filter((n) => !foldOf.has(n.id)), icon = Math.round(size * 0.74);
  const parts = shown.map((n) => {
    const p = places[n.id], inside = n.kind !== "module" && n.kind !== "actor" ? n.children?.length ?? 0 : 0;
    return `<g class="${n.id === hub ? "part hub" : "part"}" transform="translate(${n1(p.x)} ${n1(p.y)}) scale(${scale(n.id)})"><circle class="face" r="${size}"/>` + segments(size, inside).map((d) => `<path class="rim" d="${d}"/>`).join("") + `<g class="icon" transform="translate(${-icon / 2} ${-icon / 2}) scale(${(icon / 24).toFixed(3)})">${ICON_SHAPES[n.icon]}</g></g>`;
  });
  const dots = folds.map((f) => `<g transform="translate(${n1(f.x)} ${n1(f.y)})"><circle class="fold" r="17"/><text y="5" text-anchor="middle">+${f.parts.length}</text></g>`);
  const symbols = [...shown.map((n) => n.id), ...folds.map((f) => f.id)].map((id) => {
    const p = at(id), r = radius(id) + 2;
    return { id, box: [p.x - r, p.y - r, r * 2, r * 2] };
  });
  const names = [];
  const labels = [...shown].sort((a, b) => Number(b.id === hub) - Number(a.id === hub)).map((n) => {
    const p = places[n.id], r = radius(n.id), rows = wrap(n.label, 18), w = Math.max(...rows.map((t) => t.length)) * FONT * 0.56, h = rows.length * LINE;
    const spots = [
      [p.x - w / 2, p.y + r + 6, w, h],
      [p.x - w / 2, p.y - r - 6 - h, w, h],
      [p.x + r + 8, p.y - h / 2, w, h],
      [p.x - r - 8 - w, p.y - h / 2, w, h],
      ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => [p.x + sx * r * 0.85 - (sx < 0 ? w : 0), p.y + sy * r * 0.85 - (sy < 0 ? h : 0), w, h])
    ];
    const cost = (b) => names.reduce((s, o) => s + overlap(b, o) * 10, 0) + symbols.reduce((s, o) => s + (o.id === n.id ? 0 : overlap(b, o.box) * 4), 0) + points.filter((q) => q.x > b[0] - 2 && q.x < b[0] + w + 2 && q.y > b[1] && q.y < b[1] + h).length * 30 + (Math.abs(b[0]) > half - 8 || Math.abs(b[0] + w) > half - 8 ? 1e5 : 0);
    const best = spots.map((b) => ({ b, c: cost(b) })).sort((x2, y) => x2.c - y.c)[0].b;
    names.push(best);
    const x = n1(best[0] + w / 2);
    return `<text class="name" text-anchor="middle">${rows.map((t, i) => `<tspan x="${x}" y="${n1(best[1] + LINE * (i + 0.76))}">${escape(t)}</tspan>`).join("")}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[-half, -half, half * 2, half * 2].map(n1).join(" ")}" width="${Math.round(half * 2)}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
<style>
text { font: 500 ${FONT}px "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif; fill: #1b2226; }
.name { stroke: #f4f5f5; stroke-width: 4px; stroke-linejoin: round; paint-order: stroke; }
.wire { fill: none; stroke: #78848b; stroke-width: 1.6; } .tip { fill: #78848b; } .run { fill: #0b6f6a; }
.face { fill: #fff; stroke: #1b222617; } .rim { fill: none; stroke: #1b2226; stroke-width: 2.6; } .fold { fill: #dfe2e4; stroke: #1b222633; }
.icon { fill: none; stroke: #1b2226; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.hub .face { fill: #1b2226; } .hub .icon { stroke: #fff; } .hub .rim { stroke: #fff; transform: scale(.9); }
@media (prefers-reduced-motion: reduce) { .run { display: none; } }
</style>
<rect x="${n1(-half)}" y="${n1(-half)}" width="100%" height="100%" rx="24" fill="#d3d8db"/>
${discs.map((r, i) => `<circle r="${n1(r)}" fill="${["#fdfdfc", "#f3f4f4", "#e9ebec", "#dfe2e4"][Math.min(3, discs.length - 1 - i)]}"/>`).join("")}
${layout.orbits.filter((r) => r < ring - 30).map((r) => `<circle r="${n1(r)}" fill="none" stroke="#1b2226" stroke-opacity=".1" stroke-dasharray="2 5"/>`).join("")}
<circle r="${n1(ring + rim / 2)}" fill="none" stroke="#dde1e3" stroke-width="${n1(rim)}"/><circle r="${n1(ring)}" fill="none" stroke="#1b2226" stroke-opacity=".16"/><circle r="${n1(ring + rim)}" fill="none" stroke="#1b2226" stroke-opacity=".16"/>
<path d="${dialMarks(ring + rim, 180, rim * 0.22, 5, rim * 0.36)}" fill="none" stroke="#1b2226" stroke-opacity=".42"/>
${lines.join("\n")}
${dots.join("\n")}
${parts.join("\n")}
${labels.join("\n")}
</svg>
`;
}

// src/validate.ts
import { readFileSync as readFileSync4, existsSync as existsSync3 } from "fs";
import { resolve as resolvePath, isAbsolute } from "path";
var useColor = !process.env.NO_COLOR && process.stdout.isTTY;
var paint = (code) => (s) => useColor ? `\x1B[${code}m${s}\x1B[0m` : s;
var red = paint(31);
var yellow = paint(33);
var green = paint(32);
var dim = paint(2);
function formatIssues(issues) {
  return issues.map((i) => `  ${i.level === "error" ? red("error  ") : yellow("warning")} ${dim(i.path)}
          ${i.message}`).join("\n");
}
function codeIssues(doc, root) {
  const issues = [];
  const check = (file, path) => {
    const full = isAbsolute(file) ? file : resolvePath(root, file);
    if (!existsSync3(full)) issues.push({ level: "warning", path, message: `file "${file}" not found (looked in ${root}); check the path` });
  };
  const walk = (nodes, path) => nodes.forEach((n, i) => {
    const p = `${path}.children[${i}]`;
    filesOf(n).forEach((f, j) => check(f, `${p}.files[${j}]`));
    if (n.kind !== "module" && n.kind !== "actor" && n.children) walk(n.children, p);
  });
  walk(doc.children, "$");
  doc.vulnerabilities.forEach((v, i) => v.files.forEach((f, j) => check(f, `$.vulnerabilities[${i}].files[${j}]`)));
  allEdges(doc).forEach(({ id, from, to, proof }) => {
    if (!proof) return;
    const found = mentions(root, proof.file, proof.text), arrow = `the arrow "${id}" (${from} to ${to})`;
    if (found === null) issues.push({ level: "warning", path: id, message: `${arrow} gives "${proof.file}" as its proof, which is not there; find where this handoff really happens, or remove the arrow` });
    else if (!found) issues.push({ level: "warning", path: id, message: `${arrow} gives "${proof.text}" as its proof, but ${proof.file} does not contain that; look again, and remove the arrow if the handoff is not in the code` });
  });
  return issues;
}
function runValidate(file, root = projectRoot(file)) {
  let raw;
  try {
    raw = readFileSync4(file, "utf8");
  } catch {
    return { code: 1, output: `${red("error")} cannot read ${file}`, viewable: false };
  }
  let json;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    return { code: 1, output: `${red("error")} ${file} is not valid JSON: ${e.message}`, viewable: false };
  }
  const result = validateFlow(json);
  if (result.doc && result.ok) result.issues.push(...codeIssues(result.doc, root));
  const errors = result.issues.filter((i) => i.level === "error");
  const warnings = result.issues.filter((i) => i.level === "warning");
  if (!result.ok) {
    return {
      code: 1,
      viewable: result.viewable,
      output: `${formatIssues(result.issues)}

${red(`${errors.length} error${errors.length === 1 ? "" : "s"}`)}${warnings.length ? `, ${warnings.length} warning${warnings.length === 1 ? "" : "s"}` : ""}. Fix the errors and run validate again.`
    };
  }
  const tail = warnings.length ? `
${formatIssues(warnings)}

${yellow(`${warnings.length} warning${warnings.length === 1 ? "" : "s"}`)}. The map is valid, but fix these too.
` : "";
  return { code: 0, viewable: true, output: `${green("OK")} ${file} is valid.${tail}` };
}

// src/save.ts
var record = (root, files) => Object.fromEntries(files.map((f) => [f, fingerprint(root, f) ?? "missing"]));
function byFolder(files) {
  const out = {};
  [...new Set(files)].sort().forEach((f) => (out[posix3.dirname(f)] ??= []).push(posix3.basename(f)));
  return out;
}
function madeAsText({ parts, others }) {
  const block = (o) => {
    const rows = Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
    return rows.length ? `{
${rows.join(",\n")}
  }` : "{}";
  };
  return `{
  "about": "Written by flowlens. It remembers which code the map was made from.",
  "parts": ${block(parts)},
  "others": ${block(others)}
}
`;
}
var TELLS = /\b(vulnerab\w*|exploit\w*|insecure\w*|attackers?|security (hole|flaw|issue|problem|bug)s?|(not|never|n't) (checked|check|verified|verify|validated|validate|protected)|no (auth\w*|check|validation|protection|permission check)|without (checking|verifying|validating|a check|logging in|signing in|permission)|(anyone|anybody|any user) (can|could|who|with))\b/i;
function givesAway(doc, findings) {
  const open = new Set(findings.map((f) => f.nodeId));
  return allNodes(doc).filter((n) => open.has(n.id)).flatMap((n) => Object.entries(n.inspector).flatMap(([field, text2]) => {
    const hit = text2.match(TELLS);
    return hit ? [{ level: "warning", path: `${n.id}.${field}`, message: `says "${hit[0]}" about a part with an open security finding. This text can end up on GitHub, so say what the part does without pointing at the problem` }] : [];
  }));
}
function writeMap(root, doc, made) {
  const p = paths(root), { vulnerabilities: _, securityChecked: __, ...map } = doc;
  writeJson(p.map, map);
  writeFile(p.files, madeAsText(made));
  writeFile(p.picture, drawPicture(doc.children, doc.edges, `Map of ${doc.project.name}`));
  writeFile(p.readme, readmeFor(doc));
}
function writeSecurity(root, security) {
  writeFile(paths(root).ignore, "*\n");
  writeJson(paths(root).findings, security);
}
function trackedPrivately(root) {
  try {
    return execFileSync3("git", ["ls-files", PRIVATE_DIR], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
  } catch {
    return [];
  }
}
function readmeFor(doc) {
  const plain = (s) => s.replace(/\s+/g, " ").replace(/[\\`*_[\]<>|#~]/g, "\\$&");
  return `# How ${plain(doc.project.name)} works

![The main parts of ${plain(doc.project.name)} and what they hand to each other](map.svg)

${doc.children.map((n) => `- **${plain(n.label)}**: ${plain(n.inspector.summary)}`).join("\n")}

This is the top level of a map made with [flowlens](https://github.com/lavbujak06/flowlens). To look inside each part and take the quiz, install flowlens in Claude Code and ask it to "open my flowlens map".
`;
}
function runSave(file, givenRoot, replace = false) {
  let raw;
  try {
    raw = JSON.parse(readFileSync5(file, "utf8"));
  } catch (e) {
    return { code: 1, output: `error cannot read ${file}: ${e.message}` };
  }
  const root = givenRoot ?? projectRoot(file), check = validateFlow(raw), doc = check.doc;
  if (!doc || !check.ok) return { code: 1, output: `${formatIssues(check.issues.filter((i) => i.level === "error"))}

Nothing was saved. Fix the errors and run save again.` };
  const old = readJson(paths(root).map);
  if (old?.scope === "project" && doc.scope === "feature" && !replace)
    return { code: 1, output: `error this map covers one feature, and it would replace the map of the whole project. Nothing was saved. Show it with: flowlens open ${tidy(relative2(root, file))}` };
  const written = changedAt("/", file);
  const parts = Object.fromEntries(allNodes(doc).filter((n) => filesOf(n).length).map((n) => {
    const seen = record(root, filesOf(n));
    for (const f of filesOf(n)) if (changedAt(root, f) > written + 1e3) seen[f] = "changed later";
    return [n.id, seen];
  }));
  const covered = coveredBy(doc), ids = new Set(allNodes(doc).map((n) => n.id));
  const before = readSecurity(root), security = doc.securityChecked || doc.vulnerabilities.length ? { checked: doc.securityChecked ?? doc.generatedAt, findings: doc.vulnerabilities.map((v) => ({ ...v, seen: record(root, v.files) })) } : { ...before, findings: before.findings.filter((f) => ids.has(f.nodeId)) };
  const { findings } = security;
  writeSecurity(root, security);
  rmSync(paths(root).changes, { force: true });
  writeMap(root, doc, { parts, others: byFolder(sourceFiles(root).filter((f) => !covered(f))) });
  const issues = [...check.issues, ...codeIssues(doc, root), ...givesAway(doc, findings)], tracked = trackedPrivately(root), p = paths(root);
  const at = (f) => tidy(relative2(root, f));
  return {
    code: 0,
    output: [
      `Saved the map in ${at(p.map)}, with a picture of it in ${at(p.readme)}. The flowlens folder can be committed.`,
      security.checked ? savedFindings(root, findings) : "Security has not been checked. That is a separate job, for when the user asks.",
      ...warnTracked(tracked),
      ...issues.length ? [formatIssues(issues)] : []
    ].join("\n")
  };
}
var savedFindings = (root, findings) => `${findings.length} security finding${findings.length === 1 ? "" : "s"} saved in ${tidy(relative2(root, paths(root).findings))}, which git ignores.`;
var warnTracked = (tracked) => tracked.length ? [`warning git already follows ${tracked.join(", ")}, so it would still be pushed. Ask the user before running: git rm -r --cached ${PRIVATE_DIR}`] : [];
function runFindings(root, doc, file) {
  let raw;
  try {
    raw = JSON.parse(readFileSync5(file, "utf8"));
  } catch (e) {
    return { code: 1, output: `error cannot read ${file}: ${e.message}` };
  }
  if (!Array.isArray(raw)) return { code: 1, output: "error the file must be a list of findings. An empty list means the check found nothing" };
  const ids = new Set(allNodes(doc).map((n) => n.id)), findings = [], problems = [];
  raw.forEach((entry, i) => {
    const r = VulnerabilitySchema.safeParse(entry);
    if (!r.success) problems.push(...r.error.issues.map((e) => `[${i}].${e.path.join(".")}: ${e.message}`));
    else if (!ids.has(r.data.nodeId)) problems.push(`[${i}].nodeId: there is no "${r.data.nodeId}" on the map`);
    else if (findings.some((f) => f.id === r.data.id)) problems.push(`[${i}].id: "${r.data.id}" is used twice`);
    else findings.push({ ...r.data, seen: record(root, r.data.files) });
  });
  if (problems.length) return { code: 1, output: `${problems.map((p) => `error ${p}`).join("\n")}

Nothing was saved. Fix the list and run it again.` };
  writeSecurity(root, { checked: today(), findings });
  const issues = [...givesAway(doc, findings), ...codeIssues({ ...doc, children: [], edges: [], vulnerabilities: findings }, root)];
  return { code: 0, output: [savedFindings(root, findings), ...warnTracked(trackedPrivately(root)), ...issues.length ? [formatIssues(issues)] : []].join("\n") };
}

// src/patch.ts
var LISTS = ["update", "add", "remove", "checked", "ignore"];
var KEYS = ["say", ...LISTS];
function levelsOf(doc) {
  const inner = allNodes(doc).filter((n) => n.kind !== "module" && n.kind !== "actor" && n.children).map((n) => {
    const b = n;
    b.edges ??= [];
    b.quiz ??= [];
    return b;
  });
  return [Object.assign(doc, { id: "top" }), ...inner];
}
function runPatch(root, input) {
  const saved = readSaved(root), made = readMade(root);
  if ("problem" in saved) return fail(saved.problem);
  if (!made) return fail("flowlens/files.json is missing or broken. Bring it back from git, or make a new map");
  let patch;
  try {
    patch = JSON.parse(readFileSync6(input, "utf8"));
  } catch (e) {
    return fail(`cannot read ${input}: ${e.message}`);
  }
  const extra = Object.keys(patch ?? {}).filter((k) => !KEYS.includes(k));
  if (!patch || typeof patch !== "object" || Array.isArray(patch) || extra.length) return fail(`a patch is an object with only ${KEYS.join(", ")}${extra.length ? `; found ${extra.join(", ")}` : ""}`);
  for (const k of LISTS) if (patch[k] !== void 0 && !Array.isArray(patch[k])) return fail(`"${k}" must be a list`);
  if (patch.say !== void 0 && (typeof patch.say !== "string" || patch.say.length > 200)) return fail(`"say" must be one sentence of at most 200 characters`);
  const doc = JSON.parse(JSON.stringify(saved.doc)), problems = [], notes = [];
  const wasMapped = allNodes(doc).flatMap(filesOf).map(tidy), touched = new Set(patch.checked ?? []);
  const security = readSecurity(root);
  let findings = security.findings;
  for (const { id, ...fields } of patch.update ?? []) {
    const item = [...levelsOf(doc).flatMap((l) => [...l.children, ...l.edges, ...l.quiz]), ...doc.stories ?? []].find((x) => x.id === id);
    if (!item) {
      problems.push(`update: there is no "${id}" on the map`);
      continue;
    }
    const { inspector, ...rest } = fields;
    Object.assign(item, rest);
    if (inspector) item.inspector = { ...item.inspector, ...inspector };
    if (item.inspector) touched.add(id);
  }
  for (const { to, node, edge, question, story, word } of patch.add ?? []) {
    if (story) (doc.stories ??= []).push(story);
    if (word) doc.words = [...(doc.words ?? []).filter((w) => w.word.toLowerCase() !== String(word.word).toLowerCase()), word];
    if ((story || word) && !node && !edge && !question) continue;
    let level = levelsOf(doc).find((l) => l.id === to);
    if (!level) {
      const host = allNodes(doc).find((n) => n.id === to);
      if (!host || host.kind === "module" || host.kind === "actor") {
        problems.push(`add: "${to}" is not a part that can have others inside; use "top" or the id of a system, feature or step`);
        continue;
      }
      Object.assign(host, { children: [], edges: [], quiz: [] });
      level = host;
    }
    if (node) {
      level.children.push(node);
      collect([node]).forEach((id) => touched.add(id));
    }
    if (edge) level.edges.push(edge);
    if (question) level.quiz.push(question);
    if (!node && !edge && !question) problems.push(`add: give a node, an edge or a question to put in "${to}"`);
  }
  for (const id of patch.remove ?? []) {
    let found = findings.some((f) => f.id === id);
    findings = findings.filter((f) => f.id !== id);
    for (const l of levelsOf(doc)) for (const list of [l.children, l.edges, l.quiz]) {
      const at = list.findIndex((x) => x.id === id);
      if (at < 0) continue;
      list.splice(at, 1);
      found = true;
      if (list === l.children) for (const e of l.edges.filter((e2) => e2.from === id || e2.to === id)) {
        l.edges.splice(l.edges.indexOf(e), 1);
        notes.push(`also removed the arrow "${e.label}" (${e.from} to ${e.to})`);
      }
    }
    if (doc.stories?.some((s) => s.id === id)) {
      found = true;
      doc.stories = doc.stories.filter((s) => s.id !== id);
    }
    if (!found) problems.push(`remove: there is no "${id}" on the map or in the findings`);
  }
  if (problems.length) return fail(problems.join("\nerror "));
  delete doc.id;
  doc.generatedAt = today();
  const check = validateFlow(doc);
  if (!check.doc || !check.ok) return { code: 1, output: `${formatIssues(check.issues.filter((i) => i.level === "error"))}

The map was not changed. Fix the patch and run it again.` };
  const nodes = allNodes(check.doc), ids = new Set(nodes.map((n) => n.id)), covered = coveredBy(check.doc);
  const strangers = [...touched].filter((id) => !ids.has(id));
  if (strangers.length) return fail(`checked: there is no ${strangers.map((s) => `"${s}"`).join(", ")} on the map`);
  const parts = Object.fromEntries(nodes.filter((n) => filesOf(n).length).map((n) => [n.id, touched.has(n.id) ? record(root, filesOf(n)) : made.parts[n.id] ?? {}]));
  const present = new Set(sourceFiles(root).filter((f) => fingerprint(root, f) !== null));
  const others = [...listOthers(made), ...(patch.ignore ?? []).map(tidy), ...wasMapped].filter((f) => present.has(f) && !covered(f));
  const next = { parts, others: byFolder(others) };
  const kept = findings.filter((f) => ids.has(f.nodeId));
  if (kept.length !== security.findings.length) writeSecurity(root, { ...security, findings: kept });
  writeMap(root, check.doc, next);
  recordChanges(root, saved.doc, check.doc, patch.say);
  const status = getStatus(root, check.doc), changed = /* @__PURE__ */ new Set([...touched, ...(patch.update ?? []).map((u) => u.id), ...patch.remove ?? []]);
  const issues = [...check.issues, ...codeIssues(check.doc, root), ...givesAway(check.doc, kept)];
  const gone = new Set(status.arrows);
  const mine = issues.filter((i) => i.level === "warning" && (gone.has(i.path) || i.path === "$.words" || i.path.startsWith("$.stories") || [...changed].some((id) => i.message.includes(`"${id}"`) || i.path.startsWith(`${id}.`) || pathOf(check.doc, id).some((p) => i.path === p || i.path.startsWith(`${p}.`)))));
  return {
    code: 0,
    output: [
      `Updated the map (${changed.size} item${changed.size === 1 ? "" : "s"}). ${isCurrent(status) ? "It is up to date." : `Still out of date:
${describe(status)}`}`,
      ...notes,
      ...mine.length ? [formatIssues(mine)] : []
    ].join("\n")
  };
}
var fail = (why) => ({ code: 1, output: `error ${why}` });
var collect = (nodes) => allNodes({ children: nodes }).map((n) => n.id);
function pathOf(doc, id) {
  const walk = (nodes, at) => nodes.flatMap((n, i) => {
    const p = `${at}.children[${i}]`;
    return n.id === id ? [p, `${p}.inspector`] : n.kind === "module" || n.kind === "actor" ? [] : walk(n.children ?? [], p);
  });
  return walk(doc.children, "$");
}
function runShow(root, ids) {
  const saved = readSaved(root);
  if ("problem" in saved) return fail(saved.problem);
  const levels = levelsOf(saved.doc), out = [];
  for (const id of ids) {
    const level = levels.find((l) => id === "top" || l.children.some((c) => c.id === id));
    if (!level) return fail(`there is no "${id}" on the map`);
    const names = level.children.map((c) => `${c.id} (${c.label})`);
    if (id === "top") {
      out.push({ level: "top", parts: names, edges: level.edges, quiz: level.quiz, stories: saved.doc.stories, words: saved.doc.words?.map((w) => w.word) });
      continue;
    }
    const { children, edges: _, quiz: __, ...part } = level.children.find((c) => c.id === id);
    out.push({
      part: children ? { ...part, inside: children.map((c) => `${c.id} (${c.label})`) } : part,
      in: level.id,
      besides: names.filter((n) => !n.startsWith(`${id} (`)),
      edges: level.edges.filter((e) => e.from === id || e.to === id),
      quiz: level.quiz.filter((q) => q.focusNodeIds.includes(id))
    });
  }
  return { code: 0, output: out.map((o) => JSON.stringify(o, null, 1)).join("\n") };
}

// src/serve.ts
import { createServer } from "http";
import { existsSync as existsSync4, readFileSync as readFileSync7, statSync as statSync2, watch } from "fs";
import { basename as basename2, dirname as dirname2, extname, join as join4, normalize, resolve as resolve3, sep as sep2 } from "path";
import { spawn } from "child_process";
import { createHash as createHash3 } from "crypto";
import { homedir } from "os";
import { fileURLToPath } from "url";
var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json"
};
function findViewerDir() {
  const here = fileURLToPath(new URL(".", import.meta.url));
  for (const rel of ["viewer", "../viewer-dist", "../../viewer/dist"]) {
    const dir = resolve3(here, rel);
    if (existsSync4(join4(dir, "index.html"))) return dir;
  }
  return null;
}
function openBrowser(url) {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {
    });
    child.unref();
  } catch {
  }
}
var PORTS = 10;
var nameOf = (file) => createHash3("sha256").update(resolve3(file)).digest("hex").slice(0, 16);
async function findRunning(file, firstPort) {
  const ask = async (port) => {
    const url = `http://localhost:${port}`;
    try {
      const about = await (await fetch(`${url}/__about`, { signal: AbortSignal.timeout(500) })).json();
      if (about?.map !== nameOf(file) || typeof about.flowlens !== "string") return null;
      return { url, version: about.flowlens, stop: async () => {
        await fetch(`${url}/__stop`, { method: "POST", headers: { "x-flowlens": "stop" } });
      } };
    } catch {
      return null;
    }
  };
  const found = await Promise.all(Array.from({ length: PORTS }, (_, i) => firstPort + i).filter((p) => p > 0 && p < 65536).map(ask));
  return found.find((f) => f !== null) ?? null;
}
async function startServer({ file, port, viewerDir, version: version2 = "", onStop }) {
  const clients = /* @__PURE__ */ new Set();
  let timer;
  const watchFor = (path) => watch(dirname2(path), (_event, changed) => {
    if (changed && changed !== basename2(path)) return;
    clearTimeout(timer);
    timer = setTimeout(() => clients.forEach((c) => c.write("data: changed\n\n")), 150);
  });
  const root = isSavedMap(file) ? projectRoot(file) : null, watchers = [watchFor(file)];
  if (root && existsSync4(dirname2(paths(root).findings))) watchers.push(watchFor(paths(root).findings));
  let boundPort = 0;
  const handle = (req, res) => {
    const host = (req.headers.host ?? "").toLowerCase();
    if (host !== `localhost:${boundPort}` && host !== `127.0.0.1:${boundPort}`) {
      res.writeHead(403).end("forbidden host");
      return;
    }
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/flow.json") {
      try {
        const map = JSON.stringify(readMap(file));
        res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
        res.end(map);
      } catch {
        res.writeHead(404).end("map not found or not finished");
      }
      return;
    }
    if (url.pathname === "/__about") {
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      res.end(JSON.stringify({ flowlens: version2, map: nameOf(file) }));
      return;
    }
    if (url.pathname === "/__stop") {
      if (!onStop || req.method !== "POST" || req.headers["x-flowlens"] !== "stop") {
        res.writeHead(403).end("forbidden");
        return;
      }
      res.writeHead(204).end();
      onStop();
      return;
    }
    if (url.pathname === "/status.json") {
      const saved = root ? readSaved(root) : null;
      const status = root && saved && "doc" in saved ? getStatus(root, saved.doc) : null;
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      res.end(JSON.stringify(status && { ...status, last: readChanges(root) }));
      return;
    }
    if (url.pathname === "/__events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      res.write("retry: 1000\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400).end("bad request");
      return;
    }
    if (decoded.includes("\0")) {
      res.writeHead(400).end("bad request");
      return;
    }
    const rel = normalize(decoded).replace(/^([/\\])+/, "");
    let target = resolve3(viewerDir, rel || "index.html");
    if (target !== viewerDir && !target.startsWith(viewerDir + sep2)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    if (!existsSync4(target) || statSync2(target).isDirectory()) target = join4(viewerDir, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(target)] ?? "application/octet-stream" });
    res.end(readFileSync7(target));
  };
  const server = createServer((req, res) => {
    try {
      handle(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end("error");
    }
  });
  const listen = (p) => new Promise((ok, fail2) => {
    server.removeAllListeners("error").once("error", fail2);
    server.listen(p, "127.0.0.1", () => {
      boundPort = server.address().port;
      ok(boundPort);
    });
  });
  let actual = 0;
  for (let i = 0; !actual; i++) {
    const next = port + i;
    try {
      actual = await listen(port && i < PORTS && next < 65536 ? next : 0);
    } catch (e) {
      if (e.code !== "EADDRINUSE") throw e;
    }
  }
  return { url: `http://localhost:${actual}`, close: () => {
    watchers.forEach((w) => w.close());
    clients.forEach((c) => c.end());
    server.close();
  }, viewers: () => clients.size };
}
var IDLE = 30 * 6e4;
function stopWhenIdle(viewers, stop, idle = IDLE) {
  let last = Date.now();
  const timer = setInterval(() => {
    if (viewers()) last = Date.now();
    else if (Date.now() - last > idle) {
      clearInterval(timer);
      stop();
    }
  }, Math.min(3e4, idle / 2));
}
function startInBackground(file, port) {
  return new Promise((ok, fail2) => {
    const child = spawn(process.execPath, [process.argv[1], "open", file, "--wait", "--no-open", "--port", String(port)], { cwd: homedir(), detached: true, windowsHide: true, stdio: ["ignore", "ignore", "ignore", "ipc"] });
    const failed = () => fail2(new Error("The map could not be opened in the background. Run flowlens open --wait to see why."));
    child.once("error", failed);
    child.once("exit", failed);
    child.once("message", (m) => {
      child.disconnect();
      child.unref();
      ok(m.url);
    });
  });
}

// src/index.ts
var HELP = `flowlens: see how your code works

Usage
  flowlens open [map] [options]             Show the map in your browser
  flowlens stop [map]                       Stop showing the map
  flowlens status [--json]                  List the parts that are behind the code
  flowlens auto [each-reply|on-commit|off]  Choose when Claude updates the map by itself

Used by the skill
  flowlens validate [map] [--root dir]      Check a map file and list any problems
                                            (--root: where the project's files are)
  flowlens save <flow.json> [--root dir]    Save a finished map in flowlens/, and its findings in .flowlens/
                                            (--replace: also when it covers less than the saved one)
  flowlens findings <list.json>             Save the result of a security check
  flowlens show <id> [id...]                Print parts of the saved map, with their arrows and questions
  flowlens patch <patch.json>               Change parts of the saved map and leave the rest alone
  flowlens assemble <skeleton.json> <partsDir> [-o flow.json]
                                            Fill a skeleton's top-level nodes from <partsDir>/<id>.json
  flowlens --version                        Print the version

Without a file, open and validate use the map saved in this project.

Options for open
  --port <number>   Port to use (default 4173; the next free one is used if it is busy)
  --no-open         Print the address but do not launch a browser
  --wait            Keep running here until you press Ctrl+C, instead of in the background
`;
var VALUED = ["--port", "--root", "-o"];
var NO_MAP = "There is no map in this project yet. In Claude Code, type /flowlens:map to make one.";
function defaultMap() {
  const root = findProject(process.cwd());
  if (root) return paths(root).map;
  const old = resolve4("flow.json");
  return existsSync5(old) ? old : null;
}
async function main(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    console.log(HELP);
    return cmd ? 0 : 1;
  }
  if (cmd === "--version" || cmd === "-v") {
    console.log(version);
    return 0;
  }
  const valueOf = (name) => {
    const i = rest.indexOf(name);
    return i >= 0 ? rest[i + 1] : void 0;
  };
  const given = rest.filter((a, i) => !a.startsWith("--") && !VALUED.includes(a) && !VALUED.includes(rest[i - 1]));
  const has = (flag) => rest.includes(flag);
  const report = (r) => {
    (r.code ? console.error : console.log)(r.output);
    return r.code;
  };
  const usage = (text2) => {
    console.error(`Usage: flowlens ${text2}`);
    return 1;
  };
  const rootArg = valueOf("--root"), root = rootArg ? resolve4(rootArg) : void 0;
  if (cmd === "hook") {
    try {
      const out = runHook(readFileSync8(0, "utf8"));
      if (out) console.log(out);
    } catch {
    }
    return 0;
  }
  if (cmd === "assemble") {
    const [skeleton, partsDir] = given;
    if (!skeleton || !partsDir) return usage("assemble <skeleton.json> <partsDir> [-o flow.json]");
    return report(runAssemble(resolve4(skeleton), resolve4(partsDir), resolve4(valueOf("-o") ?? "flow.json")));
  }
  if (cmd === "save") return given[0] ? report(runSave(resolve4(given[0]), root, has("--replace"))) : usage("save <flow.json> [--root dir]");
  if (cmd === "validate" || cmd === "open" || cmd === "stop") {
    const file = given[0] ? resolve4(given[0]) : defaultMap();
    if (!file) {
      console.error(NO_MAP);
      return 1;
    }
    if (cmd === "validate") return report(runValidate(file, root));
    const portArg = valueOf("--port"), port = portArg === void 0 ? 4173 : Number(portArg);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      console.error(`Invalid --port: ${portArg}`);
      return 1;
    }
    const running = await findRunning(file, port || 4173);
    if (cmd === "stop") {
      await running?.stop();
      console.log(running ? "Stopped." : "The map was not open.");
      return 0;
    }
    const check = runValidate(file);
    if (!check.viewable) {
      console.error(check.output);
      return 1;
    }
    if (check.code) console.error(`${check.output}
Opening it anyway.
`);
    const viewerDir = findViewerDir();
    if (!viewerDir) {
      console.error("The viewer is not built. In the repo, run: npm run build");
      return 1;
    }
    const show = (url, how) => {
      console.log(`flowlens is running at ${url}
${how} The page reloads when the map changes.`);
      if (isSavedMap(file)) console.log(runStatus(projectRoot(file), false).output);
      if (!has("--no-open")) openBrowser(url);
    };
    if (!has("--wait")) {
      if (running && running.version !== version) await running.stop();
      const url = running?.version === version ? running.url : await startInBackground(file, port);
      show(url, "It keeps running in the background, and stops by itself half an hour after you close the page.");
      return 0;
    }
    const server = await startServer({ file, port, viewerDir, version, onStop: () => setTimeout(() => process.exit(0), 50) });
    if (process.send) {
      process.send({ url: server.url });
      stopWhenIdle(server.viewers, () => process.exit(0));
    }
    show(server.url, "Press Ctrl+C to stop.");
    return -1;
  }
  if (["status", "show", "patch", "auto", "findings"].includes(cmd)) {
    const project = findProject(root ?? process.cwd());
    if (!project) {
      console.error(NO_MAP);
      return 1;
    }
    if (cmd === "status") return report(runStatus(project, has("--json")));
    if (cmd === "auto") return report(runAuto(project, given[0]));
    if (cmd === "findings") {
      if (!given[0]) return usage("findings <list.json>");
      const saved = readSaved(project);
      return report("problem" in saved ? { code: 1, output: `error ${saved.problem}` } : runFindings(project, saved.doc, resolve4(given[0])));
    }
    if (cmd === "show") return given.length ? report(runShow(project, given)) : usage("show <id> [id...]");
    return given[0] ? report(runPatch(project, resolve4(given[0]))) : usage("patch <patch.json>");
  }
  console.error(`Unknown command: ${cmd}

${HELP}`);
  return 1;
}
main(process.argv.slice(2)).then((code) => {
  if (code >= 0) process.exit(code);
}, (e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
