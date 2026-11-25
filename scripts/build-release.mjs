#!/usr/bin/env node

/**
 * Territory War — Tek Komutla İmzalı Release Android (AAB + APK) ve iOS Sync Betiği
 *
 * Kullanım:
 *   node scripts/build-release.mjs            # mevcut sürümle imzalı AAB + APK üretir
 *   node scripts/build-release.mjs --bump     # versionCode +1, versionName patch +1 artırıp üretir
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WORKSPACE_DIR = path.resolve(ROOT_DIR, '..');
const CLIENT_DIR = path.join(ROOT_DIR, 'client');
const ANDROID_DIR = path.join(CLIENT_DIR, 'android');
const GRADLE_APP_PATH = path.join(ANDROID_DIR, 'app', 'build.gradle');
const KEYSTORE_PROPS_PATH = path.join(ANDROID_DIR, 'keystore.properties');

const RELEASE_AAB_PATH = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
const RELEASE_APK_PATH = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
const OUT_RELEASES_DIR = path.join(WORKSPACE_DIR, 'releases');

const shouldBump = process.argv.includes('--bump');

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    console.log(`\n▶ ${command} ${args.join(' ')}`);
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: true,
      ...options,
    });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Komut hata ile sonlandı (${code}): ${command} ${args.join(' ')}`));
    });
    child.on('error', reject);
  });
}

function resolveJavaHome() {
  // Gradle 8.14 + Capacitor 7 için en uyumlu sürüm JDK 21'dir
  const jdksDir = path.join(os.homedir(), '.jdks');
  if (fs.existsSync(jdksDir)) {
    const jdk21 = fs
      .readdirSync(jdksDir)
      .find((d) => !d.startsWith('.') && d.includes('21') && fs.existsSync(path.join(jdksDir, d, 'bin', 'java.exe')));
    if (jdk21) return path.join(jdksDir, jdk21);
  }
  const candidates = [
    'C:\\Program Files\\Eclipse Adoptium\\jdk-21',
    'C:\\Program Files\\Java\\jdk-21',
    'C:\\Program Files\\Android\\Android Studio\\jbr',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  if (process.env.JAVA_HOME && fs.existsSync(process.env.JAVA_HOME)) return process.env.JAVA_HOME;
  return null;
}

function readVersion() {
  const content = fs.readFileSync(GRADLE_APP_PATH, 'utf8');
  const codeMatch = content.match(/versionCode\s+(\d+)/);
  const nameMatch = content.match(/versionName\s+"([^"]+)"/);
  return {
    versionCode: codeMatch ? parseInt(codeMatch[1], 10) : 1,
    versionName: nameMatch ? nameMatch[1] : '1.0.0',
  };
}

function bumpVersion() {
  let content = fs.readFileSync(GRADLE_APP_PATH, 'utf8');
  const prev = readVersion();
  const nextCode = prev.versionCode + 1;
  const parts = prev.versionName.split('.').map((n) => parseInt(n, 10));
  while (parts.length < 3) parts.push(0);
  const nextName = Number.isNaN(parts[2]) ? prev.versionName : `${parts[0]}.${parts[1]}.${parts[2] + 1}`;

  content = content.replace(/versionCode\s+\d+/, `versionCode ${nextCode}`);
  content = content.replace(/versionName\s+"[^"]+"/, `versionName "${nextName}"`);
  fs.writeFileSync(GRADLE_APP_PATH, content, 'utf8');

  // Root package.json sürümünü de senkronize tut
  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = nextName;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  console.log(`🔼 Sürüm artırıldı: ${prev.versionName} (${prev.versionCode}) → ${nextName} (${nextCode})`);
  return { versionCode: nextCode, versionName: nextName };
}

async function main() {
  if (!fs.existsSync(KEYSTORE_PROPS_PATH)) {
    throw new Error(
      `Release imzalama dosyası bulunamadı: ${KEYSTORE_PROPS_PATH}\n` +
        'Önce keystore.properties oluşturulmalıdır.',
    );
  }

  const ver = shouldBump ? bumpVersion() : readVersion();
  console.log(`⚔️  Territory War Release Derlemesi — v${ver.versionName} (kod ${ver.versionCode})`);

  await runCommand('npm', ['run', 'mobile:sync'], { cwd: ROOT_DIR });

  const env = { ...process.env };
  const javaHome = resolveJavaHome();
  if (javaHome) {
    env.JAVA_HOME = javaHome;
    env.PATH = `${path.join(javaHome, 'bin')}${path.delimiter}${env.PATH}`;
    console.log(`  ✓ JAVA_HOME: ${javaHome}`);
  }

  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  await runCommand(gradlew, ['bundleRelease', 'assembleRelease'], { cwd: ANDROID_DIR, env });

  if (!fs.existsSync(RELEASE_AAB_PATH) || !fs.existsSync(RELEASE_APK_PATH)) {
    throw new Error('Release AAB veya APK çıktısı üretilemedi.');
  }

  fs.mkdirSync(OUT_RELEASES_DIR, { recursive: true });
  const outAab = path.join(OUT_RELEASES_DIR, 'territory-war-playstore.aab');
  const outApk = path.join(OUT_RELEASES_DIR, 'territory-war-android.apk');
  const rootApk = path.join(WORKSPACE_DIR, 'territory-war.apk');

  fs.copyFileSync(RELEASE_AAB_PATH, outAab);
  fs.copyFileSync(RELEASE_APK_PATH, outApk);
  fs.copyFileSync(RELEASE_APK_PATH, rootApk);

  const aabMb = (fs.statSync(outAab).size / (1024 * 1024)).toFixed(2);
  const apkMb = (fs.statSync(outApk).size / (1024 * 1024)).toFixed(2);

  console.log('\n✅ İMZALI RELEASE DERLEMESİ TAMAMLANDI');
  console.log(`   Sürüm: v${ver.versionName} (versionCode ${ver.versionCode})`);
  console.log(`   Google Play AAB: ${outAab} (${aabMb} MB)`);
  console.log(`   İmzalı APK:      ${outApk} (${apkMb} MB)`);
}

main().catch((err) => {
  console.error('\n❌ Hata:', err.message);
  process.exit(1);
});
