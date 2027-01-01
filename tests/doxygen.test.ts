import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSite } from "../src/build/build-site.jsx";
import { resolveConfig } from "../src/config/config.js";
import { readDoxygen } from "../src/model/doxygen.js";
import { prepareDoxygenData } from "../src/render/prepare.js";

describe("Doxygen XML input", () => {
  let cwd: string;
  function fixture(file: string, xml: string) {
    writeFileSync(join(cwd, file), xml);
  }

  function build(specPath?: string) {
    return buildSite({
      cwd,
      specPath,
      doxygenPath: ".",
      outDir: "site",
      assetPaths: { stylesCss: join(cwd, "style"), clientJs: join(cwd, "script") },
      config: resolveConfig({ site: { title: "Geometry", basePath: "/lib" } }),
    });
  }

  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "periwinkle-xml-"));
    fixture("style", "");
    fixture("script", "");
    fixture(
      "index.xml",
      `<doxygenindex version="9.9.9-test">
      <compound kind="file" refid="point_8h"><name>point.h</name></compound>
      <compound kind="file" refid="private_8h"><name>private.h</name></compound>
      <compound kind="file" refid="point_8c"><name>point.c</name></compound>
    </doxygenindex>`,
    );
    fixture(
      "private_8h.xml",
      `<doxygen><compounddef kind="file" id="private_8h">
      <location file="Sources/Math/shared/private.h"/><briefdescription>Secret</briefdescription>
    </compounddef></doxygen>`,
    );
  });

  afterEach(() => rmSync(cwd, { recursive: true, force: true }));

  it("publishes only the C reference and keeps public member documentation", async () => {
    fixture(
      "point_8h.xml",
      `<doxygen><compounddef kind="file" id="point_8h">
      <location file="/tmp/work/Sources/Math/include/geo/point.h"/>
      <innerclass refid="structPoint">Point</innerclass>
      <briefdescription><para>Plane geometry.</para></briefdescription>
      <sectiondef>
        <memberdef kind="function" id="fn"><name>translate</name>
          <type><ref refid="structPoint">Point</ref> *</type><argsstring>(Point *p, int dx)</argsstring>
          <param><type>Point *</type><declname>p</declname></param>
          <param><type>int</type><declname>dx</declname><defval>42</defval></param>
          <briefdescription><para>Shift &lt;point&gt; &amp; return.</para></briefdescription>
          <detaileddescription><para><parameterlist kind="param"><parameteritem>
            <parameternamelist><parametername>dx</parametername></parameternamelist>
            <parameterdescription><para>Horizontal offset.</para></parameterdescription>
          </parameteritem></parameterlist>
          <parameterlist kind="retval">
            <parameteritem><parameternamelist><parametername>OK</parametername></parameternamelist>
              <parameterdescription><para>Point moved.</para></parameterdescription></parameteritem>
            <parameteritem><parameternamelist><parametername>OUTSIDE</parametername></parameternamelist>
              <parameterdescription><para>Out of bounds.</para></parameterdescription></parameteritem>
          </parameterlist>
          <simplesect kind="return"><para>Translated point.</para></simplesect></para></detaileddescription>
        </memberdef>
        <memberdef kind="define" id="def"><name>ORIGIN</name><initializer>17</initializer></memberdef>
        <memberdef kind="typedef" id="alias"><name>Distance</name><type>double</type></memberdef>
        <memberdef kind="enum" id="axis"><name>Axis</name><enumvalue id="xx"><name>AXIS_X</name>
          <initializer>= 23</initializer><briefdescription>Horizontal axis.</briefdescription>
        </enumvalue></memberdef>
      </sectiondef>
      <programlisting>Secret code</programlisting>
    </compounddef></doxygen>`,
    );
    fixture(
      "structPoint.xml",
      `<doxygen><compounddef kind="struct" id="structPoint">
      <compoundname>Point</compoundname>
      <location file="/tmp/work/Sources/Math/include/geo/point.h"/>
      <sectiondef><memberdef kind="variable" id="x"><name>x</name><type>float</type>
        <briefdescription>Abscissa.</briefdescription>
      </memberdef></sectiondef>
    </compounddef></doxygen>`,
    );
    const result = await build();
    expect(result.files.sort()).toEqual(["client.js", "index.html", "styles.css"]);
    const html = readFileSync(join(result.outDir, "index.html"), "utf8");
    for (const value of [
      "/lib/styles.css",
      "Geometry",
      "Math",
      "geo/point.h",
      "Plane geometry.",
      "translate",
      "Shift &lt;point&gt; &amp; return.",
      "Horizontal offset.",
      "42",
      "Translated point.",
      "<code>OK</code>",
      "Point moved.",
      "<code>OUTSIDE</code>",
      "Out of bounds.",
      "ORIGIN",
      "Distance",
      "AXIS_X",
      "Horizontal axis.",
      "23",
      "Abscissa.",
      'id="c-fn"',
      'href="#c-fn"',
      'id="c-x"',
      'id="c-xx"',
    ])
      expect(html).toContain(value);
    expect(html).not.toMatch(/openapi|Secret|\/tmp\/work|9\.9\.9-test/i);
  });

  it("keeps a callback's arguments once when Doxygen repeats them", () => {
    fixture(
      "point_8h.xml",
      `<doxygen><compounddef kind="file" id="point_8h">
      <location file="Geometry/include/geo/point.h"/>
      <sectiondef><memberdef kind="typedef" id="callback"><name>Visit</name>
        <definition>typedef void Visit(Point p)</definition><argsstring>(Point p)</argsstring>
      </memberdef></sectiondef>
    </compounddef></doxygen>`,
    );
    const reference = readDoxygen(join(cwd, "index.xml"));
    expect(reference.modules[0]?.headers[0]?.declarations[0]?.signature).toBe(
      "typedef void Visit(Point p);",
    );
  });

  it("prepares C examples from a guide for syntax highlighting and copying", async () => {
    const config = resolveConfig({
      customSections: [
        { id: "intro", title: "Start", markdown: "Example\n\n```c\nPoint p = {0};\n```\n\nDone." },
      ],
    });
    const data = await prepareDoxygenData({ modules: [], anchors: new Set() }, config);
    expect(Object.values(data.codeBlocks)).toEqual([
      expect.objectContaining({
        code: "Point p = {0};",
        language: "c",
        html: expect.stringContaining("shiki"),
      }),
    ]);
  });

  it.each(["objective-c", "swift", "rust", "toml", "bash", "json"])(
    "highlights %s guide blocks without changing the copy source",
    async (language) => {
      const markdown = ["```" + language, "a = 1", "```", "", "```unknown", "raw", "```"].join(
        "\n",
      );
      const config = resolveConfig({ customSections: [{ id: "guide", title: "Guide", markdown }] });
      const data = await prepareDoxygenData({ modules: [], anchors: new Set() }, config);
      expect(Object.values(data.codeBlocks)).toEqual([
        expect.objectContaining({
          code: "a = 1",
          language,
          html: expect.stringContaining("shiki"),
        }),
      ]);
      expect(data.guideParts?.get("guide")?.at(-1)?.markdown).toContain("raw");
    },
  );

  it("names anonymous enums by their public constants and retains the link target", () => {
    fixture(
      "point_8h.xml",
      `<doxygen><compounddef kind="file" id="point_8h">
      <location file="Geometry/include/geo/point.h"/>
      <sectiondef><memberdef kind="enum" id="coords"><name>@012345678</name>
        <enumvalue id="x"><name>AXIS_X</name></enumvalue>
        <enumvalue id="y"><name>AXIS_Y</name></enumvalue>
      </memberdef></sectiondef>
    </compounddef></doxygen>`,
    );
    const reference = readDoxygen(cwd);
    expect(reference.modules[0]?.headers[0]?.declarations[0]).toMatchObject({
      name: "AXIS_X, AXIS_Y",
      anchor: "c-coords",
    });
  });

  it("requires exactly one source", async () => {
    await expect(build("a.json")).rejects.toThrow(/one source/);
  });

  it.each(["../outside", "/absolute", "sub/file"])("rejects unsafe compound %s", async (refid) => {
    fixture(
      "index.xml",
      `<doxygenindex><compound kind="file" refid="${refid}"><name>a.h</name></compound></doxygenindex>`,
    );
    await expect(build()).rejects.toThrow(/refid/);
  });

  it("rejects symlinked compounds", async () => {
    symlinkSync(join(cwd, "private_8h.xml"), join(cwd, "point_8h.xml"));
    await expect(build()).rejects.toThrow(/symbolic link/);
  });

  it.each(["<!DOCTYPE doxygen><doxygen/>", "<doxygen>", "<wrong/>"])(
    "names invalid input %s",
    async (xml) => {
      fixture("point_8h.xml", xml);
      await expect(build()).rejects.toThrow(/point_8h\.xml/);
    },
  );
});
