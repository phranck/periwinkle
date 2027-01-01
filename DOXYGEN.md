# C libraries and Doxygen XML

Use the comments in the public headers as the source for a C reference. Each module in the sidebar opens a list of headers. Inside each header, a list of symbols links to the declarations. Search includes parameters, fields, enumeration values and return descriptions.

## Try it with a single header

Create `Geometry/include/geo/point.h`.

```c
/** @file point.h
 *  @brief Coordinates in a plane.
 */

/** @brief A point measured from the origin. */
typedef struct {
    float x; /**< Horizontal coordinate. */
    float y; /**< Vertical coordinate. */
} Point;

/** @brief Move a point along the horizontal axis.
 *  @param point Starting position.
 *  @param dx Distance to move.
 *  @return The new position.
 */
Point translate(Point point, float dx);
```

Save the following as `Doxyfile`. List only directories that you intend to publish. Doxygen chooses which headers and declarations leave the library.

```ini
INPUT = Geometry/include
RECURSIVE = YES
FILE_PATTERNS = *.h
OPTIMIZE_OUTPUT_FOR_C = YES
TYPEDEF_HIDES_STRUCT = YES
GENERATE_LATEX = NO
GENERATE_HTML = NO
GENERATE_XML = YES
XML_PROGRAMLISTING = NO
WARN_AS_ERROR = YES
```

Run these commands from the directory containing the Doxyfile.

```sh
doxygen Doxyfile
npx periwinkle build --doxygen xml --out site
npx periwinkle preview --dir site
```

Publish only `site/`. Keep the XML export in your build directory. It can contain source paths and other internal information. Use a fresh output directory for each build.

## Configure the site

Use the usual [configuration](CONFIGURATION.md) to set the title, theme, navigation and custom Markdown sections. An introductory section is a good place for a working example.

```ts
import { defineConfig } from "periwinkle";

export default defineConfig({
  site: { title: "Geometry", description: "Coordinates in a plane.", basePath: "/docs" },
});
```

Pass either `--doxygen` (a directory or its `index.xml`) or an OpenAPI source (`--spec` or the config's `spec`). The equivalent library option is `buildSite({ doxygenPath: "xml", outDir: "site", config: resolveConfig({}) })`. Use `readDoxygen` and `prepareDoxygenData` to embed the reference in `ApiDocs`.

## What the importer reads

- The XML index and referenced files must be regular files in the same directory. DTDs and symbolic links are rejected. Use Doxygen's default flat XML layout.
- For `Geometry/include/geo/point.h` the module is `Geometry` and the include is `geo/point.h`. The importer skips C sources and paths with a `shared`, `private` or `internal` directory.
- Functions, structures, unions, enumerations, typedefs, macros and variables appear with their documented members. The importer preserves common inline formatting, lists and links to known symbols. It omits source listings.
- The HTTP integration guide, contract download and configuration builder are omitted. The generated reference includes the same search, light and dark themes, copy controls and links to individual declarations.

## Code in articles

Use fenced blocks labelled `c`, `objective-c`, `swift`, `rust`, `toml`, `bash` or `json` in custom sections. The generated examples use the same syntax colours and copy controls as the reference. Other languages retain their Markdown formatting.

The packaged stylesheet uses Barlow for body text (400) and navigation (500), Barlow Condensed for chapter titles (500), Gugi for text added to the header logo link (400) and FiraCode Nerd Font for code (400) with contextual ligatures. Ship the generated `pw-fonts` directory alongside `styles.css`, including the licences. When supplying your own asset paths, copy the font directory yourself or provide a matching stylesheet.
