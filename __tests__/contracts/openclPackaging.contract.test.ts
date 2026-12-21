/**
 * Adreno OpenCL packaging contract (no native build needed — the Kotlin/Gradle side is audited here).
 *
 * The llama.rn prebuilt path needs three things to stay true: the phone's libOpenCL.so is declared
 * optional in the manifest, the Khronos loader stub is excluded from packaging, and CI verifies the
 * hexagon_opencl variant + 16 KB page alignment before building. Breaking any of them makes OpenCL
 * silently run on CPU (or fail to load the stub) with no local ./gradlew to catch it.
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('OpenCL packaging contract', () => {
  it('declares libOpenCL.so as an optional native library in the manifest', () => {
    expect(read('android/app/src/main/AndroidManifest.xml')).toContain(
      '<uses-native-library android:name="libOpenCL.so" android:required="false" />',
    );
  });

  it('excludes the Khronos loader stub so the phone libOpenCL.so is used', () => {
    expect(read('android/app/build.gradle')).toContain('excludes += ["**/libOpenCL.so"]');
  });

  it('verifies the llama.rn OpenCL variant and 16 KB alignment in CI before building', () => {
    const workflow = read('.github/workflows/build-debug-apk.yml');
    expect(workflow).toContain('hexagon_opencl');
    expect(workflow).toContain('16384');
    expect(workflow.indexOf('hexagon_opencl')).toBeLessThan(workflow.indexOf('./gradlew assembleRelease'));
  });
});
