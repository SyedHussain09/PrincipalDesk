import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const gradlePath = resolve(
  "apps",
  "tauri",
  "src-tauri",
  "gen",
  "android",
  "app",
  "build.gradle.kts"
);
const propertiesPath = resolve(
  "apps",
  "tauri",
  "src-tauri",
  "gen",
  "android",
  "keystore.properties"
);

if (!existsSync(gradlePath)) {
  throw new Error("Run `tauri android init --ci` before configuring Android signing.");
}
if (!existsSync(propertiesPath)) {
  throw new Error("The protected CI job must create keystore.properties before signing.");
}

let gradle = readFileSync(gradlePath, "utf8");
const newline = gradle.includes("\r\n") ? "\r\n" : "\n";

const missingImports = ["java.io.FileInputStream", "java.util.Properties"].filter(
  (className) => !gradle.includes(`import ${className}`)
);

if (missingImports.length > 0) {
  gradle = `${missingImports.map((className) => `import ${className}`).join(newline)}${newline}${newline}${gradle}`;
}

if (!gradle.includes('create("release")')) {
  const buildTypesMarker = `${newline}    buildTypes {`;
  const buildTypesIndex = gradle.indexOf(buildTypesMarker);
  if (buildTypesIndex === -1) {
    throw new Error("The generated Android Gradle template has no buildTypes block.");
  }
  const signingConfig = [
    "",
    "    signingConfigs {",
    '        create("release") {',
    '            val keystorePropertiesFile = rootProject.file("keystore.properties")',
    "            val keystoreProperties = Properties()",
    "            keystoreProperties.load(FileInputStream(keystorePropertiesFile))",
    '            keyAlias = keystoreProperties["keyAlias"] as String',
    '            keyPassword = keystoreProperties["password"] as String',
    '            storeFile = file(keystoreProperties["storeFile"] as String)',
    '            storePassword = keystoreProperties["password"] as String',
    "        }",
    "    }"
  ].join(newline);
  gradle = `${gradle.slice(0, buildTypesIndex)}${signingConfig}${gradle.slice(buildTypesIndex)}`;
}

if (!gradle.includes('signingConfig = signingConfigs.getByName("release")')) {
  const releaseBlock = /getByName\("release"\)\s*\{\r?\n/;
  if (!releaseBlock.test(gradle)) {
    throw new Error("The generated Android Gradle template has no release build type.");
  }
  gradle = gradle.replace(
    releaseBlock,
    (match) =>
      `${match}                signingConfig = signingConfigs.getByName("release")${newline}`
  );
}

writeFileSync(gradlePath, gradle, "utf8");
process.stdout.write("Generated Android project configured for protected release signing.\n");
