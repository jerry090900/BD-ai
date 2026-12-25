/**
 * llama.rn OpenCL variant-selection contract (no native build needed — the Java side is audited here).
 *
 * On a Snapdragon 7s Gen 4 (SM7635-AC) the stock RNLlama.java required `hasHexagon` for the
 * `rnllama_jni_v8_2_dotprod_i8mm_hexagon_opencl` variant, and `hasAdrenoGpuHint()` only matched
 * SM8xxx — so OpenCL never loaded on the phone. Our patch-package patch widens the Adreno hint and
 * gates the variant on `hasHexagon || hasAdreno`, while Hexagon stays 8-series only.
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '../..');
const patchPath = path.join(root, 'patches/llama.rn+0.13.0-b12973.patch');
const patch = fs.readFileSync(patchPath, 'utf8');

describe('llama.rn OpenCL variant contract', () => {
  it('ships a patch for the installed llama.rn version', () => {
    expect(fs.existsSync(patchPath)).toBe(true);
    expect(patch).toContain('node_modules/llama.rn/android/src/main/java/com/rnllama/RNLlama.java');
  });

  it('loads the hexagon_opencl variant when the device has an Adreno GPU but no Hexagon hint', () => {
    expect(patch).toContain('hasDotProd && hasI8mm && (hasHexagon || hasAdreno)');
    expect(patch).not.toContain('+        if (hasDotProd && hasI8mm && hasHexagon && hasAdreno)');
  });

  it('matches Snapdragon 4/6/7/8 SOC models for the Adreno hint, including SM7635-AC', () => {
    expect(patch).toContain('Pattern.compile("\\\\bSM[4678]\\\\d{3}\\\\b")');
    const adrenoPattern = /\bSM[4678]\d{3}\b/;
    expect(adrenoPattern.test('SM7635-AC')).toBe(true);
    expect(adrenoPattern.test('SM8650')).toBe(true);
    expect(adrenoPattern.test('SM8550')).toBe(true);
  });

  it('is applied to the installed llama.rn sources by postinstall', () => {
    const installed = path.join(root, 'node_modules/llama.rn/android/src/main/java/com/rnllama/RNLlama.java');
    const java = fs.readFileSync(installed, 'utf8');
    expect(java).toContain('if (hasDotProd && hasI8mm && (hasHexagon || hasAdreno)) {');
    expect(java).toContain('ADRENO_SOC_PATTERN.matcher(socModel).find()');
  });

  it('keeps the Hexagon support check restricted to 8-series chips', () => {
    // isHexagonSupported() still consults SNAPDRAGON_8_SERIES_SOC_PATTERN (\bSM8\d{3}\b), untouched.
    expect(patch).toContain('SNAPDRAGON_8_SERIES_SOC_PATTERN');
    expect(patch).not.toContain('-  private static final Pattern SNAPDRAGON_8_SERIES_SOC_PATTERN');
    const snapdragon8 = /\bSM8\d{3}\b/;
    expect(snapdragon8.test('SM7635-AC')).toBe(false);
    expect(snapdragon8.test('SM8535')).toBe(true);
  });
});
