/**
 * The video/image JNI library exports a symbol for every native method the app declares.
 *
 * The Kotlin module loads `offgrid_video` and calls its `external fun`s by JNI's
 * name-based binding: `Java_<package>_<Class>_<method>`. A symbol under another
 * package (the app was `ai.offgridmobile` before it was renamed) is not found and
 * every call fails with UnsatisfiedLinkError. There is no JNI_OnLoad/RegisterNatives,
 * so the symbol names ARE the binding - checked here against the real files.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '../../..');
const KOTLIN = path.join(ROOT, 'android/app/src/main/java/com/jerry090900/bd/video/VideoGenerationModule.kt');
const CPP = path.join(ROOT, 'android/app/src/main/cpp/video/video-jni.cpp');

describe('VideoGenerationModule JNI symbols', () => {
  const kotlin = fs.readFileSync(KOTLIN, 'utf8');
  const cpp = fs.readFileSync(CPP, 'utf8');
  const packageName = /^package ([\w.]+)/m.exec(kotlin)![1];
  const className = /class (\w+)\s*\(/.exec(kotlin)![1];
  const nativeMethods = [...kotlin.matchAll(/external fun (\w+)\s*\(/g)].map(match => match[1]);
  const jniPrefix = `Java_${packageName.replace(/\./g, '_')}_${className}_`;

  it('declares native methods, and the library exports each one under this package', () => {
    expect(nativeMethods.length).toBeGreaterThan(0);
    const missing = nativeMethods.filter(method => !cpp.includes(`${jniPrefix}${method}(`));
    expect(missing).toEqual([]);
  });

  it('has no symbol left under the old upstream package', () => {
    expect(cpp).not.toMatch(/Java_ai_offgridmobile_/);
  });

  it('binds statically: no RegisterNatives hides a mismatch', () => {
    expect(cpp).not.toMatch(/RegisterNatives|JNI_OnLoad/);
  });
});
