/**
 * Doxygen stores an index and one XML document per compound in one directory.
 * Only the index and explicitly referenced, local XML files are inputs.
 */

import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SaxesParser } from "saxes";

/** Mixed content in source order, including inline references in C types. */
export interface Element {
  tag: string;
  offset: number;
  attributes: Record<string, string>;
  content: (Element | string)[];
}

/** Direct children of a given kind. */
export function children(element: Element, tag: string): Element[] {
  return element.content.filter(
    (part): part is Element => typeof part !== "string" && part.tag === tag,
  );
}

/** All nested occurrences, for example parameter lists embedded in paragraphs. */
export function descendants(element: Element, tag: string): Element[] {
  return element.content.flatMap((part): Element[] =>
    typeof part === "string" ? [] : part.tag === tag ? [part] : descendants(part, tag),
  );
}

/** Preserve the spaces around inline elements before normalizing the whole value. */
function collect(element: Element): string {
  return element.content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part.tag === "sp" || part.tag === "linebreak") return " ";
      return collect(part);
    })
    .join("");
}

/** Plain text for a type, identifier or other short XML value. */
export function value(element: Element, tag?: string): string {
  const node = tag ? children(element, tag)[0] : element;
  return node ? collect(node).replace(/\s+/g, " ").trim() : "";
}

/** Doxygen reference IDs also serve as basenames and HTML fragment identifiers. */
export function identifier(id: string | undefined): string {
  if (!id || !/^[\w@-]+$/.test(id)) throw new Error("Invalid Doxygen refid");
  return id;
}

/**
 * Read a single XML document. No DTD, external entities, subdirectories,
 * symlinks or special files are part of a public Doxygen export.
 *
 * @param directory Absolute directory containing index.xml.
 * @param id Base name of a compound, or the index itself.
 * @param root Expected root element.
 * @throws Error naming the invalid document.
 */
export function readXml(directory: string, id: string, root: string): Element {
  const file = join(directory, `${identifier(id)}.xml`);
  try {
    const stat = lstatSync(file);
    if (stat.isSymbolicLink()) throw new Error("Unexpected symbolic link");
    if (!stat.isFile()) throw new Error("Expected a regular file");
    const parser = new SaxesParser({ xmlns: false });
    const tree: Element = { tag: "", offset: 0, attributes: {}, content: [] };
    const stack = [tree];
    let current = tree;
    parser.on("doctype", () => {
      throw new Error("DOCTYPE is not supported");
    });
    parser.on("opentag", ({ name, attributes }) => {
      const node: Element = { tag: name, offset: parser.position, attributes, content: [] };
      current.content.push(node);
      stack.push(node);
      current = node;
    });
    parser.on("closetag", () => {
      stack.pop();
      current = stack.at(-1) ?? tree;
    });
    parser.on("text", (text) => current.content.push(text));
    parser.on("cdata", (text) => current.content.push(text));
    parser.write(readFileSync(file, "utf8")).close();
    const document = children(tree, root)[0];
    if (!document) throw new Error(`Expected <${root}>`);
    return document;
  } catch (error) {
    throw new Error(
      `Cannot read Doxygen XML ${file}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
