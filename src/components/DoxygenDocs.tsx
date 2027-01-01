/** The C reference shares the navigation, chapter, card, field and code primitives. */
import { Fragment, type ReactNode } from "react";
import type { CDeclaration, DoxygenReference, Prose } from "../model/doxygen.js";
import type { DocsData } from "../render/prepare.js";
import { ContentCard } from "./ContentCard.jsx";
import { CodeIcon } from "./icons.jsx";
import { Chapter, CodeBlock } from "./primitives.jsx";

/** Only render known formatting and cross-links with a target on this page. */
function renderProse(parts: Prose, reference: DoxygenReference): ReactNode {
  return parts.map((part) =>
    typeof part === "string" ? part : <Fragment key={part.offset}>{renderPart(part)}</Fragment>,
  );

  function renderPart(part: Exclude<Prose[number], string>): ReactNode {
    const body = renderProse(part.content, reference);
    switch (part.tag) {
      case "para":
        return part.content.some(
          (child) =>
            typeof child !== "string" &&
            ["orderedlist", "itemizedlist", "simplesect"].includes(child.tag),
        ) ? (
          <div>{body}</div>
        ) : (
          <p>{body}</p>
        );
      case "orderedlist":
        return <ol>{body}</ol>;
      case "itemizedlist":
        return <ul>{body}</ul>;
      case "listitem":
        return <li>{body}</li>;
      case "bold":
        return <strong>{body}</strong>;
      case "emphasis":
        return <em>{body}</em>;
      case "computeroutput":
        return <code>{body}</code>;
      case "ref":
        return part.target && reference.anchors.has(part.target) ? (
          <a className="content-link" href={`#${part.target}`}>
            {body}
          </a>
        ) : (
          body
        );
      default:
        return body;
    }
  }
}

function MemberTable({ item, reference }: { item: CDeclaration; reference: DoxygenReference }) {
  const values = item.kind === "enum";
  const fields = item.kind === "struct" || item.kind === "union";
  const showType = item.members.some((member) => member.type);
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="pw-fields" style={{ overflowWrap: "normal" }}>
        <thead>
          <tr>
            <th scope="col">{values ? "Value" : fields ? "Field" : "Parameter"}</th>
            {showType ? <th scope="col">Type</th> : null}
            <th scope="col">Description</th>
          </tr>
        </thead>
        <tbody>
          {item.members.map((member) => (
            <tr key={member.anchor ?? member.name} id={member.anchor} className="pw-fields__row">
              <td className="pw-fields__name">
                <code>
                  {member.anchor ? <a href={`#${member.anchor}`}>{member.name}</a> : member.name}
                  {member.initial ? ` = ${member.initial}` : ""}
                </code>
              </td>
              {showType ? (
                <td className="pw-fields__type">
                  <code>{member.type}</code>
                </td>
              ) : null}
              <td
                className="pw-fields__description"
                style={{ minWidth: "14ch", overflowWrap: "break-word" }}
              >
                <div className="pw-markdown">{renderProse(member.description, reference)}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One chapter per include, with a search entry and a deep link per declaration. */
export function DoxygenDocs({ data, reference }: { data: DocsData; reference: DoxygenReference }) {
  return reference.modules.flatMap((group) =>
    group.headers.map((header) => (
      <Chapter id={header.anchor} title={header.name} icon={<CodeIcon />} key={header.anchor}>
        <div
          className="pw-markdown card-content-inset"
          data-api-search-entry=""
          data-api-search-group={group.name}
          data-api-search-title={header.name}
          data-api-search-kind="chapter"
          data-api-search-target={header.anchor}
        >
          {renderProse(header.description, reference)}
          {header.declarations.length > 0 ? (
            <p>
              {header.declarations.map((item) => (
                <span key={item.anchor}>
                  <a className="content-link" href={`#${item.anchor}`}>
                    <code>{item.name}</code>
                  </a>{" "}
                </span>
              ))}
            </p>
          ) : null}
        </div>
        {header.declarations.map((item) => {
          const block = data.codeBlocks[item.anchor];
          const kind = item.kind === "define" ? "macro" : item.kind;
          return (
            <div
              key={item.anchor}
              id={item.anchor}
              style={{ minWidth: 0 }}
              data-api-search-entry=""
              data-api-search-group={`${group.name} / ${header.name}`}
              data-api-search-title={item.name}
              data-api-search-addon={kind}
              data-api-search-kind="declaration"
            >
              <ContentCard>
                <ContentCard.Header>
                  <ContentCard.Header.Title>
                    <a href={`#${item.anchor}`}>{item.name}</a>
                  </ContentCard.Header.Title>
                  <ContentCard.Header.Addon>
                    <code>{kind}</code>
                  </ContentCard.Header.Addon>
                </ContentCard.Header>
                <ContentCard.Body>
                  <ContentCard.Body.Stack>
                    <div className="pw-markdown card-content-inset">
                      {renderProse(item.description, reference)}
                    </div>
                    {block ? (
                      <CodeBlock block={block} showCopyButton={data.config.features.copyButton} />
                    ) : null}
                    {item.members.length > 0 ? (
                      <MemberTable item={item} reference={reference} />
                    ) : null}
                    {item.returns.length > 0 ? (
                      <div className="pw-markdown card-content-inset">
                        <strong>Returns</strong>
                        {renderProse(item.returns, reference)}
                      </div>
                    ) : null}
                  </ContentCard.Body.Stack>
                </ContentCard.Body>
              </ContentCard>
            </div>
          );
        })}
      </Chapter>
    )),
  );
}
