/** Normalize a public Doxygen XML export for a static C library reference. */
import { basename, dirname } from "node:path";
import { children, descendants, type Element, identifier, readXml, value } from "./doxygen-xml.js";

/** Only known markup survives the XML import. All other prose is plain text. */
export type Prose = (string | { tag: string; offset: number; target?: string; content: Prose })[];

/** A parameter, a field or an enumerator, with its documented default or initializer. */
export interface CMember {
  name: string;
  type: string;
  description: Prose;
  initial: string;
  anchor?: string;
}

/** One public declaration in the order in which the header documents it. */
export interface CDeclaration {
  anchor: string;
  kind: string;
  name: string;
  description: Prose;
  signature: string;
  members: CMember[];
  returns: Prose;
}

/** A header as a host includes it, without the path to the checkout. */
export interface CHeader {
  name: string;
  anchor: string;
  description: Prose;
  declarations: CDeclaration[];
}

/** Headers sharing the same public include directory. */
export interface CModule {
  name: string;
  headers: CHeader[];
}

/** Build-time data for reference navigation and cross-links. */
export interface DoxygenReference {
  modules: CModule[];
  anchors: Set<string>;
}

function prose(node: Element): Prose {
  return node.content.flatMap((part): Prose => {
    if (typeof part === "string") return [part];
    if (["parameterlist", "programlisting"].includes(part.tag)) return [];
    if (part.tag === "simplesect" && part.attributes.kind === "return") return [];
    const content = prose(part);
    if (part.tag === "ref" && part.attributes.refid) {
      return [{ tag: "ref", offset: part.offset, target: `c-${part.attributes.refid}`, content }];
    }
    if (part.tag === "sp" || part.tag === "linebreak") return [" "];
    if (part.tag === "para" && content.every((text) => typeof text === "string" && !text.trim()))
      return [];
    return [{ tag: part.tag, offset: part.offset, content }];
  });
}

function description(node: Element): Prose {
  return ["briefdescription", "detaileddescription"].flatMap((tag) =>
    children(node, tag).flatMap(prose),
  );
}

function members(node: Element): Element[] {
  return children(node, "sectiondef")
    .flatMap((section) => children(section, "memberdef"))
    .filter(({ attributes }) => !attributes.prot || attributes.prot === "public");
}

function field(node: Element): CMember {
  return {
    name: value(node, "name"),
    type: [value(node, "type"), value(node, "argsstring")].filter(Boolean).join(""),
    initial: value(node, "initializer").replace(/^=\s*/, ""),
    description: description(node),
    anchor: `c-${identifier(node.attributes.id)}`,
  };
}

function parameters(node: Element): CMember[] {
  const docs = new Map<string, Prose>();
  for (const list of descendants(node, "parameterlist")) {
    if (list.attributes.kind !== "param") continue;
    for (const item of children(list, "parameteritem")) {
      for (const param of descendants(item, "parametername")) {
        docs.set(value(param), children(item, "parameterdescription").flatMap(prose));
      }
    }
  }
  const params = children(node, "param")
    .map((param) => {
      const name = value(param, "declname") || value(param, "defname");
      const result = {
        name,
        type: value(param, "type") + value(param, "array"),
        initial: value(param, "defval"),
        description: docs.get(name) ?? [],
      };
      docs.delete(name);
      return result;
    })
    .filter((param) => param.name || (param.type && param.type !== "void"));
  // Callback typedefs may carry documented parameters only in their comment.
  for (const [name, description] of docs) params.push({ name, description, type: "", initial: "" });
  return params;
}

function returnDocumentation(node: Element): Prose {
  const result = descendants(node, "simplesect")
    .filter((section) => section.attributes.kind === "return")
    .flatMap(prose);
  for (const list of descendants(node, "parameterlist")) {
    if (list.attributes.kind !== "retval") continue;
    for (const item of children(list, "parameteritem")) {
      const names = descendants(item, "parametername").map((name) => value(name));
      const body = children(item, "parameterdescription").flatMap(prose);
      const label = { tag: "computeroutput", offset: item.offset, content: [names.join(", ")] };
      const first = body[0];
      if (first && typeof first !== "string" && first.tag === "para") {
        first.content.unshift(label, " ");
      } else {
        body.unshift({ tag: "para", offset: item.offset, content: [label] });
      }
      result.push(...body);
    }
  }
  return result;
}

function declaration(node: Element): CDeclaration {
  const kind = node.attributes.kind ?? "";
  let name = value(node, "name") || value(node, "compoundname");
  const args = value(node, "argsstring");
  const type = value(node, "type");
  let signature = "";
  let rows: CMember[];
  switch (kind) {
    case "struct":
    case "union":
      rows = members(node).map(field);
      break;
    case "enum":
      rows = children(node, "enumvalue").map(field);
      // Doxygen assigns an internal @number to an enum without a C name.
      if (!name || name.startsWith("@")) {
        const constants = rows
          .slice(0, 2)
          .map((row) => row.name)
          .join(", ");
        name = constants ? constants + (rows.length > 2 ? ", …" : "") : "Anonymous enum";
      }
      break;
    case "define": {
      rows = parameters(node);
      const args = rows.length ? `(${rows.map((row) => row.name).join(", ")})` : "";
      signature = `#define ${name}${args} ${value(node, "initializer")}`.trim();
      break;
    }
    default: {
      rows = parameters(node);
      const prefix = kind === "typedef" ? "typedef " : "";
      const definition = value(node, "definition") || `${prefix}${type} ${name}`;
      const initializer = value(node, "initializer");
      const prototype = definition.endsWith(args) ? definition : definition + args;
      signature = `${prototype}${initializer ? ` ${initializer}` : ""};`;
    }
  }
  return {
    name,
    kind,
    signature,
    members: rows,
    anchor: `c-${identifier(node.attributes.id)}`,
    description: description(node),
    returns: returnDocumentation(node),
  };
}

function location(node: Element): string {
  return children(node, "location")[0]?.attributes.file?.replaceAll("\\", "/") ?? "";
}

function headerPath(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (!/\.h$/i.test(path) || parts.some((name) => /^(?:private|internal|shared|\.\.)$/i.test(name)))
    return;
  const include = parts.lastIndexOf("include");
  if (include !== -1)
    return {
      module: parts[include - 1] ?? parts[include + 1] ?? "Headers",
      name: parts.slice(include + 1).join("/"),
    };
  if (/^(?:\/|[a-z]:\/)/i.test(path)) return { module: "Headers", name: basename(path) };
  return { module: parts.at(-2) ?? "Headers", name: basename(path) };
}

function compound(directory: string, ref: Element): Element {
  const id = identifier(ref.attributes.refid);
  const xml = readXml(directory, id, "doxygen");
  const node = children(xml, "compounddef").find((candidate) => candidate.attributes.id === id);
  if (!node) throw new Error(`Missing compound ${id} in ${id}.xml`);
  return node;
}

/**
 * Load documented C headers and the structures they reference.
 *
 * @param path Absolute path to a Doxygen XML directory or its index.xml.
 * @returns Grouped declarations and all reachable documentation anchors.
 * @throws Error when the export is malformed or contains no public headers.
 */
export function readDoxygen(path: string): DoxygenReference {
  const directory = basename(path) === "index.xml" ? dirname(path) : path;
  const index = readXml(directory, "index", "doxygenindex");
  const modules = new Map<string, CModule>();
  const anchors = new Set<string>();
  for (const entry of children(index, "compound")) {
    if (entry.attributes.kind !== "file" || !/\.h$/i.test(value(entry, "name"))) continue;
    const file = compound(directory, entry);
    const header = headerPath(location(file));
    if (file.attributes.kind !== "file" || !header) continue;
    const group = modules.get(header.module) ?? { name: header.module, headers: [] as CHeader[] };
    modules.set(group.name, group);
    const anchor = `c-${identifier(file.attributes.id)}`;
    anchors.add(anchor);
    const declarations: CDeclaration[] = [];
    for (const inner of children(file, "innerclass")) {
      const record = compound(directory, inner);
      if (
        location(record) !== location(file) ||
        !["struct", "union"].includes(record.attributes.kind ?? "")
      )
        continue;
      declarations.push(declaration(record));
    }
    for (const item of members(file)) {
      if (location(item) && location(item) !== location(file)) continue;
      declarations.push(declaration(item));
    }
    for (const item of declarations) {
      anchors.add(item.anchor);
      for (const row of item.members) if (row.anchor) anchors.add(row.anchor);
    }
    group.headers.push({ name: header.name, anchor, description: description(file), declarations });
  }
  if (!modules.size) throw new Error("Doxygen index.xml contains no public C headers");
  return { modules: [...modules.values()], anchors };
}
