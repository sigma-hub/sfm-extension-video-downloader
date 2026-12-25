import { readFile, writeFile } from 'node:fs/promises';

const RELEASES_URL = 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest';
const MANIFEST_URL = new URL('../package.json', import.meta.url);
const LOCKFILE_URL = new URL('../package-lock.json', import.meta.url);

async function fetchLatestRelease() {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(RELEASES_URL, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error(`Could not read the latest yt-dlp release: HTTP ${response.status}`);
  }
  return response.json();
}

async function readJson(url) {
  return JSON.parse(await readFile(url, 'utf8'));
}

async function writeJson(url, data) {
  await writeFile(url, `${JSON.stringify(data, null, 2)}\n`);
}

function bumpPatchVersion(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return [major, minor, patch + 1].join('.');
}

const manifest = await readJson(MANIFEST_URL);
const lockfile = await readJson(LOCKFILE_URL);
const release = await fetchLatestRelease();
const ytDlp = manifest.binaries.find(binary => binary.id === 'yt-dlp');

if (ytDlp.version === release.tag_name) {
  console.log(`yt-dlp ${ytDlp.version} is already the latest version`);
}
else {
  for (const asset of ytDlp.assets) {
    const fileName = asset.downloadUrl.split('/').pop();
    const releaseAsset = release.assets.find(({ name }) => name === fileName);
    if (!releaseAsset?.digest?.startsWith('sha256:')) {
      throw new Error(`yt-dlp ${release.tag_name} has no SHA-256 digest for ${fileName}`);
    }
    asset.downloadUrl = releaseAsset.browser_download_url;
    asset.integrity = releaseAsset.digest;
  }

  console.log(`yt-dlp ${ytDlp.version} -> ${release.tag_name}`);
  ytDlp.version = release.tag_name;
  manifest.version = bumpPatchVersion(manifest.version);
  lockfile.version = manifest.version;
  lockfile.packages[''].version = manifest.version;
  await writeJson(MANIFEST_URL, manifest);
  await writeJson(LOCKFILE_URL, lockfile);
}
