import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { isValidDistrictForDivision, isValidDivision } from './src/data/bangladesh.ts';
import {
  PLAYER_ROLES,
  type AdminMatchRecord,
  type MatchStatus,
  type PlayerEntry,
  type PlayerMatchView,
  type RegistrationStatus,
  type TeamRegistrationRecord,
  type TutorialVideoConfig,
} from './src/types/tournament.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'tournament.db');

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS registrations (
    id TEXT PRIMARY KEY,
    team_name TEXT NOT NULL,
    team_logo TEXT NOT NULL,
    leader_name TEXT NOT NULL,
    leader_phone TEXT NOT NULL,
    division TEXT NOT NULL,
    district TEXT NOT NULL,
    players_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_registrations_created_at ON registrations(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_registrations_team_name ON registrations(team_name);

  CREATE TABLE IF NOT EXISTS tutorial_video (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('upload', 'url', 'none')),
    video_url TEXT NOT NULL,
    file_name TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    assigned_team_id TEXT NOT NULL,
    title TEXT NOT NULL,
    match_date TEXT NOT NULL,
    match_time TEXT NOT NULL,
    room_id TEXT NOT NULL,
    room_password TEXT NOT NULL,
    instructions TEXT NOT NULL,
    header_logo TEXT NOT NULL,
    match_screenshot TEXT NOT NULL,
    footer_logo TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft', 'pending', 'published', 'completed')),
    claimed_at TEXT NOT NULL DEFAULT '',
    claimed_by_uid TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (assigned_team_id) REFERENCES registrations(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_matches_team_id ON matches(assigned_team_id);
  CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status);
`);

const TEMP_CHUNKS_DIR = path.resolve(UPLOADS_DIR, '.chunks');
fs.mkdirSync(TEMP_CHUNKS_DIR, { recursive: true });

interface AdminRow {
  id: number;
  email: string;
  password_hash: string;
  salt: string;
  created_at: string;
}

interface TutorialVideoRow {
  id: number;
  title: string;
  description: string;
  source_type: 'upload' | 'url' | 'none';
  video_url: string;
  file_name: string;
  updated_at: string;
}

interface RegistrationRow {
  id: string;
  team_name: string;
  team_logo: string;
  leader_name: string;
  leader_phone: string;
  division: string;
  district: string;
  players_json: string;
  status: RegistrationStatus;
  created_at: string;
  updated_at: string;
}

interface MatchJoinedRow {
  id: string;
  assigned_team_id: string;
  assigned_team_name: string;
  assigned_team_logo: string;
  assigned_division: string;
  assigned_district: string;
  title: string;
  match_date: string;
  match_time: string;
  room_id: string;
  room_password: string;
  instructions: string;
  header_logo: string;
  match_screenshot: string;
  footer_logo: string;
  status: MatchStatus;
  claimed_at: string;
  claimed_by_uid: string;
  created_at: string;
  updated_at: string;
}

interface AuthenticatedRequest extends Request {
  adminEmail?: string;
}

interface PlayerAuthenticatedRequest extends Request {
  playerTeamId?: string;
  playerUid?: string;
  playerName?: string;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 15) {
    return false;
  }
  entry.count += 1;
  return true;
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyScryptPassword(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, stored);
}

function signTokenPayload(payloadObj: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

function parseVerifiedToken(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [payload, signature] = parts;
  if (!payload || !signature) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeStringMatch(signature, expectedSig)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function createAuthToken(email: string): string {
  return signTokenPayload({
    role: 'admin',
    sub: email,
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomUUID(),
  });
}

function verifyAuthToken(token: string): { email: string } | null {
  const decoded = parseVerifiedToken(token);
  if (!decoded || decoded.role !== 'admin' || typeof decoded.sub !== 'string') {
    return null;
  }
  return { email: decoded.sub };
}

function createPlayerToken(teamId: string, playerUid: string, playerName: string): string {
  return signTokenPayload({
    role: 'player',
    teamId,
    playerUid,
    playerName,
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomUUID(),
  });
}

function verifyPlayerToken(
  token: string,
): { teamId: string; playerUid: string; playerName: string } | null {
  const decoded = parseVerifiedToken(token);
  if (
    !decoded ||
    decoded.role !== 'player' ||
    typeof decoded.teamId !== 'string' ||
    typeof decoded.playerUid !== 'string'
  ) {
    return null;
  }
  return {
    teamId: decoded.teamId,
    playerUid: decoded.playerUid,
    playerName: typeof decoded.playerName === 'string' ? decoded.playerName : '',
  };
}

function getEnvAdminCredentials(): { email: string; password: string } | null {
  const email = process.env.ADMIN_EMAIL?.trim() ?? '';
  const password = process.env.ADMIN_PASSWORD?.trim() ?? '';
  if (email.length > 0 && password.length > 0) {
    return { email: email.toLowerCase(), password };
  }
  return null;
}

function getStoredAdmin(): AdminRow | undefined {
  return db
    .prepare('SELECT id, email, password_hash, salt, created_at FROM admins WHERE id = 1')
    .get() as AdminRow | undefined;
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifyAuthToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  req.adminEmail = verified.email;
  next();
}

function requirePlayer(
  req: PlayerAuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Team verification required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifyPlayerToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired team session.' });
    return;
  }
  req.playerTeamId = verified.teamId;
  req.playerUid = verified.playerUid;
  req.playerName = verified.playerName;
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

function isValidDob(dob: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return false;
  }
  const parsed = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const year = parsed.getUTCFullYear();
  return year >= 1960 && parsed.getTime() <= Date.now() && parsed.toISOString().startsWith(dob);
}

function isValidPlayerRole(role: string): boolean {
  return (PLAYER_ROLES as readonly string[]).includes(role);
}

function normalizeStoredPlayer(raw: unknown, index: number): PlayerEntry {
  const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const playerName =
    typeof item.playerName === 'string'
      ? item.playerName
      : typeof item.name === 'string'
        ? item.name
        : '';
  return {
    slot: typeof item.slot === 'number' ? item.slot : index + 1,
    playerName,
    inGameName: typeof item.inGameName === 'string' ? item.inGameName : '',
    uid: typeof item.uid === 'string' ? item.uid : '',
    dob: typeof item.dob === 'string' ? item.dob : '',
    role: typeof item.role === 'string' ? item.role : '',
  };
}

function serializeRegistration(row: RegistrationRow): TeamRegistrationRecord {
  let players: PlayerEntry[] = [];
  try {
    const parsed = JSON.parse(row.players_json);
    if (Array.isArray(parsed)) {
      players = Array.from({ length: 6 }, (_, idx) => normalizeStoredPlayer(parsed[idx], idx));
    }
  } catch {
    players = Array.from({ length: 6 }, (_, idx) => normalizeStoredPlayer({}, idx));
  }
  return {
    id: row.id,
    teamName: row.team_name,
    teamLogo: row.team_logo,
    leaderName: row.leader_name,
    leaderPhone: row.leader_phone,
    division: row.division,
    district: row.district,
    players,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeStoredDatabaseRecords(): void {
  const rows = db
    .prepare('SELECT id, players_json FROM registrations')
    .all() as unknown as Array<{ id: string; players_json: string }>;

  const updateStmt = db.prepare('UPDATE registrations SET players_json = ? WHERE id = ?');

  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.players_json);
      const sourceArr = Array.isArray(parsed) ? parsed : [];
      const normalized = Array.from({ length: 6 }, (_, idx) =>
        normalizeStoredPlayer(sourceArr[idx], idx),
      );
      const nextJson = JSON.stringify(normalized);
      if (nextJson !== row.players_json) {
        updateStmt.run(nextJson, row.id);
      }
    } catch {
      const fallback = Array.from({ length: 6 }, (_, idx) => normalizeStoredPlayer({}, idx));
      updateStmt.run(JSON.stringify(fallback), row.id);
    }
  }

  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // ignore checkpoint errors if another reader holds a lock
  }
}

normalizeStoredDatabaseRecords();

function sanitizeCsvCell(value: string): string {
  const normalized = value.replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(normalized) ? `'${normalized}` : normalized;
  return `"${safe.replace(/"/g, '""')}"`;
}

function getTutorialVideoConfig(): TutorialVideoConfig {
  const row = db
    .prepare('SELECT * FROM tutorial_video WHERE id = 1')
    .get() as TutorialVideoRow | undefined;
  if (!row) {
    return {
      title: 'How to Register Your Squad',
      description: 'Step-by-step registration guide for GAMING SOBUJ 2M.',
      sourceType: 'none',
      videoUrl: '',
      fileName: '',
      updatedAt: '',
    };
  }
  return {
    title: row.title,
    description: row.description,
    sourceType: row.source_type,
    videoUrl: row.video_url,
    fileName: row.file_name,
    updatedAt: row.updated_at,
  };
}

function removeUploadedVideoFile(videoUrl: string): void {
  if (!videoUrl.startsWith('/uploads/')) {
    return;
  }
  const baseName = path.basename(videoUrl);
  if (!/^[a-zA-Z0-9._-]+$/.test(baseName)) {
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, baseName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return;
  }
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

function decodeSafeHeader(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string' || !value.trim()) {
    return fallback;
  }
  try {
    return decodeURIComponent(value).trim().slice(0, maxLen) || fallback;
  } catch {
    return value.trim().slice(0, maxLen) || fallback;
  }
}

function isValidHttpsVideoUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return rawUrl.length <= 500;
  } catch {
    return false;
  }
}

function resolveVideoExtension(contentType: string, originalFileName: string): string | null {
  const extMap: Record<string, string> = {
    'video/mp4': '.mp4',
    'video/x-m4v': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
  };
  if (extMap[contentType]) {
    return extMap[contentType];
  }
  if (!contentType || contentType === 'application/octet-stream') {
    const lowerExt = path.extname(originalFileName).toLowerCase();
    if (lowerExt === '.mp4' || lowerExt === '.webm' || lowerExt === '.mov') {
      return lowerExt;
    }
  }
  return null;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createProjectZipBuffer(rootDir: string): Buffer {
  const excludedDirNames = new Set(['node_modules', '.git', '.aistudio']);
  const excludedRootRelPaths = new Set(['dist', 'data']);
  const excludedFilePrefixes = ['.env'];
  const allowedHiddenFiles = new Set(['.env.example', '.gitignore']);

  const collectedFiles: Array<{ relPath: string; absPath: string }> = [];

  function walk(dir: string, relBase: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.isSymbolicLink()) {
        continue;
      }
      const absPath = path.resolve(dir, entry.name);
      if (!absPath.startsWith(rootDir + path.sep)) {
        continue;
      }
      const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (excludedDirNames.has(entry.name) || excludedRootRelPaths.has(relPath)) {
          continue;
        }
        walk(absPath, relPath);
      } else if (entry.isFile()) {
        if (
          excludedFilePrefixes.some((prefix) => entry.name.startsWith(prefix)) &&
          !allowedHiddenFiles.has(entry.name)
        ) {
          continue;
        }
        if (entry.name.endsWith('.db') || entry.name.endsWith('.db-wal') || entry.name.endsWith('.db-shm')) {
          continue;
        }
        collectedFiles.push({ relPath, absPath });
      }
    }
  }

  walk(rootDir, '');

  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const file of collectedFiles) {
    const rawData = fs.readFileSync(file.absPath);
    const compressedData = zlib.deflateRawSync(rawData);
    const crc = computeCrc32(rawData);
    const nameBuf = Buffer.from(file.relPath, 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x5421, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedData.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedData.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localChunks.push(localHeader, nameBuf, compressedData);
    centralChunks.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compressedData.length;
  }

  const centralDirBuffer = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(collectedFiles.length, 8);
  eocd.writeUInt16LE(collectedFiles.length, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuffer, eocd]);
}

function isValidImageDataUrl(value: string, maxChars: number): boolean {
  return (
    value.length > 0 &&
    value.length <= maxChars &&
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

function isValidMatchStatus(value: string): value is MatchStatus {
  return value === 'draft' || value === 'pending' || value === 'published' || value === 'completed';
}

function isValidMatchDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function serializeAdminMatch(row: MatchJoinedRow): AdminMatchRecord {
  return {
    id: row.id,
    assignedTeamId: row.assigned_team_id,
    assignedTeamName: row.assigned_team_name,
    assignedTeamLogo: row.assigned_team_logo,
    assignedDivision: row.assigned_division,
    assignedDistrict: row.assigned_district,
    title: row.title,
    matchDate: row.match_date,
    matchTime: row.match_time,
    roomId: row.room_id,
    roomPassword: row.room_password,
    instructions: row.instructions,
    headerLogo: row.header_logo,
    matchScreenshot: row.match_screenshot,
    footerLogo: row.footer_logo,
    status: row.status,
    claimedAt: row.claimed_at,
    claimedByUid: row.claimed_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializePlayerMatch(row: MatchJoinedRow): PlayerMatchView {
  const isPublished = row.status === 'published';
  const isClaimed = Boolean(row.claimed_at);
  const revealCredentials = isPublished && isClaimed;

  return {
    id: row.id,
    assignedTeamId: row.assigned_team_id,
    assignedTeamName: row.assigned_team_name,
    title: row.title,
    matchDate: row.match_date,
    matchTime: row.match_time,
    instructions: row.instructions,
    headerLogo: row.header_logo,
    matchScreenshot: row.match_screenshot,
    footerLogo: row.footer_logo,
    status: row.status === 'completed' ? 'completed' : 'published',
    claimed: isClaimed,
    claimedAt: row.claimed_at,
    claimedByUid: row.claimed_by_uid,
    roomId: revealCredentials ? row.room_id : '',
    roomPassword: revealCredentials ? row.room_password : '',
    updatedAt: row.updated_at,
  };
}

const MATCH_SELECT_SQL = `
  SELECT
    m.*,
    r.team_name AS assigned_team_name,
    r.team_logo AS assigned_team_logo,
    r.division AS assigned_division,
    r.district AS assigned_district
  FROM matches m
  INNER JOIN registrations r ON r.id = m.assigned_team_id
`;

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envAdmin = getEnvAdminCredentials();
    if (envAdmin) {
      res.json({ configured: true, source: 'env' });
      return;
    }
    const storedAdmin = getStoredAdmin();
    if (storedAdmin) {
      res.json({ configured: true, source: 'database' });
      return;
    }
    res.json({ configured: false, source: 'none' });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }

    if (getEnvAdminCredentials() || getStoredAdmin()) {
      res.status(403).json({ error: 'Admin account is already configured.' });
      return;
    }

    const body = req.body as { email?: unknown; password?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid admin email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const now = new Date().toISOString();

    try {
      db.exec('BEGIN IMMEDIATE');
      const existing = getStoredAdmin();
      if (existing) {
        db.exec('ROLLBACK');
        res.status(403).json({ error: 'Admin account is already configured.' });
        return;
      }
      db.prepare(
        'INSERT INTO admins (id, email, password_hash, salt, created_at) VALUES (1, ?, ?, ?, ?)',
      ).run(email, passwordHash, salt, now);
      db.exec('COMMIT');
    } catch {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      res.status(403).json({ error: 'Admin account is already configured.' });
      return;
    }

    const token = createAuthToken(email);
    res.status(201).json({ token, email });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please try again later.' });
      return;
    }

    const body = req.body as { email?: unknown; password?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Admin email and password are required.' });
      return;
    }

    const envAdmin = getEnvAdminCredentials();
    if (envAdmin) {
      const emailOk = timingSafeStringMatch(email, envAdmin.email);
      const passOk = timingSafeStringMatch(password, envAdmin.password);
      if (!emailOk || !passOk) {
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }
      const token = createAuthToken(envAdmin.email);
      res.json({ token, email: envAdmin.email });
      return;
    }

    const storedAdmin = getStoredAdmin();
    if (!storedAdmin) {
      res.status(400).json({ error: 'Admin credentials have not been set up yet.' });
      return;
    }

    const emailOk = timingSafeStringMatch(email, storedAdmin.email.toLowerCase());
    const passOk = verifyScryptPassword(password, storedAdmin.salt, storedAdmin.password_hash);
    if (!emailOk || !passOk) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    const token = createAuthToken(storedAdmin.email);
    res.json({ token, email: storedAdmin.email });
  });

  app.get('/api/admin/verify', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.json({ valid: true, email: req.adminEmail });
  });

  app.post('/api/registrations', (req: Request, res: Response) => {
    const body = req.body as {
      teamName?: unknown;
      teamLogo?: unknown;
      leaderName?: unknown;
      leaderPhone?: unknown;
      division?: unknown;
      district?: unknown;
      players?: unknown;
      confirmed?: unknown;
    };

    const teamName = typeof body?.teamName === 'string' ? body.teamName.trim() : '';
    const teamLogo = typeof body?.teamLogo === 'string' ? body.teamLogo.trim() : '';
    const leaderName = typeof body?.leaderName === 'string' ? body.leaderName.trim() : '';
    const leaderPhone = typeof body?.leaderPhone === 'string' ? body.leaderPhone.trim() : '';
    const division = typeof body?.division === 'string' ? body.division.trim() : '';
    const district = typeof body?.district === 'string' ? body.district.trim() : '';
    const confirmed = body?.confirmed === true;

    if (teamName.length < 2 || teamName.length > 60) {
      res.status(400).json({ error: 'Team name must be between 2 and 60 characters.' });
      return;
    }

    if (
      !teamLogo ||
      teamLogo.length > 350_000 ||
      !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(teamLogo)
    ) {
      res.status(400).json({ error: 'Please upload a valid team logo image (PNG, JPG, or WebP).' });
      return;
    }

    if (leaderName.length < 2 || leaderName.length > 60) {
      res.status(400).json({ error: 'Team leader name must be between 2 and 60 characters.' });
      return;
    }

    const phoneDigits = leaderPhone.replace(/\D/g, '');
    if (
      leaderPhone.length < 6 ||
      leaderPhone.length > 20 ||
      !/^[+\d\s-]+$/.test(leaderPhone) ||
      phoneDigits.length < 10
    ) {
      res.status(400).json({ error: 'Enter a valid team leader phone number (at least 10 digits).' });
      return;
    }

    if (!isValidDivision(division)) {
      res.status(400).json({ error: 'Select a valid division.' });
      return;
    }

    if (!isValidDistrictForDivision(division, district)) {
      res.status(400).json({ error: 'Selected district does not match the chosen division.' });
      return;
    }

    if (!Array.isArray(body?.players) || body.players.length < 4 || body.players.length > 6) {
      res.status(400).json({ error: 'Provide player details for slots 1 to 6 (first 4 mandatory).' });
      return;
    }

    const sanitizedPlayers: PlayerEntry[] = [];
    const seenUids = new Set<string>();

    for (let i = 0; i < 6; i += 1) {
      const slotNum = i + 1;
      const isMandatory = i < 4;
      const raw = (body.players[i] ?? {}) as {
        playerName?: unknown;
        inGameName?: unknown;
        uid?: unknown;
        dob?: unknown;
        role?: unknown;
      };

      const playerName = typeof raw?.playerName === 'string' ? raw.playerName.trim() : '';
      const inGameName = typeof raw?.inGameName === 'string' ? raw.inGameName.trim() : '';
      const uid = typeof raw?.uid === 'string' ? raw.uid.trim() : '';
      const dob = typeof raw?.dob === 'string' ? raw.dob.trim() : '';
      const role = typeof raw?.role === 'string' ? raw.role.trim() : '';

      const isCompletelyEmpty = !playerName && !inGameName && !uid && !dob && !role;

      if (!isMandatory && isCompletelyEmpty) {
        sanitizedPlayers.push({
          slot: slotNum,
          playerName: '',
          inGameName: '',
          uid: '',
          dob: '',
          role: '',
        });
        continue;
      }

      if (isMandatory || playerName) {
        if (playerName.length < 2 || playerName.length > 50) {
          res.status(400).json({
            error: `Player 0${slotNum} Name must be between 2 and 50 characters.`,
          });
          return;
        }
      }

      if (isMandatory || inGameName) {
        if (inGameName.length < 2 || inGameName.length > 40) {
          res.status(400).json({
            error: `Player 0${slotNum} In-Game Name must be between 2 and 40 characters.`,
          });
          return;
        }
      }

      if (isMandatory || uid) {
        if (uid.length < 3 || uid.length > 30 || !/^[A-Za-z0-9_.-]+$/.test(uid)) {
          res.status(400).json({
            error: `Player 0${slotNum} UID must be 3–30 valid characters (letters, numbers, _, ., -).`,
          });
          return;
        }
        const normalizedUid = uid.toLowerCase();
        if (seenUids.has(normalizedUid)) {
          res.status(400).json({ error: `Duplicate UID detected within squad: ${uid}` });
          return;
        }
        seenUids.add(normalizedUid);
      }

      if (isMandatory || dob) {
        if (!isValidDob(dob)) {
          res.status(400).json({
            error: `Player 0${slotNum} Date of Birth must be a valid date.`,
          });
          return;
        }
      }

      if (isMandatory || role) {
        if (!isValidPlayerRole(role)) {
          res.status(400).json({
            error: `Player 0${slotNum} Role must be selected from the valid role list.`,
          });
          return;
        }
      }

      sanitizedPlayers.push({
        slot: slotNum,
        playerName,
        inGameName,
        uid,
        dob,
        role,
      });
    }

    if (!confirmed) {
      res.status(400).json({ error: 'Please confirm your registration details before submitting.' });
      return;
    }

    const id = `GS2M-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO registrations (
        id, team_name, team_logo, leader_name, leader_phone,
        division, district, players_json, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).run(
      id,
      teamName,
      teamLogo,
      leaderName,
      leaderPhone,
      division,
      district,
      JSON.stringify(sanitizedPlayers),
      now,
      now,
    );

    res.status(201).json({
      id,
      teamName,
      division,
      district,
      status: 'pending',
      createdAt: now,
    });
  });

  app.get('/api/admin/registrations', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : 'all';

    let rows: RegistrationRow[];
    if (statusFilter === 'pending' || statusFilter === 'approved' || statusFilter === 'rejected') {
      rows = db
        .prepare('SELECT * FROM registrations WHERE status = ? ORDER BY created_at DESC')
        .all(statusFilter) as unknown as RegistrationRow[];
    } else {
      rows = db
        .prepare('SELECT * FROM registrations ORDER BY created_at DESC')
        .all() as unknown as RegistrationRow[];
    }

    let records = rows.map(serializeRegistration);
    if (search) {
      records = records.filter(
        (r) =>
          r.teamName.toLowerCase().includes(search) ||
          r.leaderName.toLowerCase().includes(search) ||
          r.leaderPhone.toLowerCase().includes(search) ||
          r.division.toLowerCase().includes(search) ||
          r.district.toLowerCase().includes(search) ||
          r.id.toLowerCase().includes(search) ||
          r.players.some(
            (p) =>
              p.playerName.toLowerCase().includes(search) ||
              p.inGameName.toLowerCase().includes(search) ||
              p.uid.toLowerCase().includes(search) ||
              p.role.toLowerCase().includes(search),
          ),
      );
    }

    res.json({ registrations: records });
  });

  app.patch(
    '/api/admin/registrations/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '').trim();
      const body = req.body as { status?: unknown };
      const status = typeof body?.status === 'string' ? body.status.trim().toLowerCase() : '';

      if (status !== 'pending' && status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }

      const now = new Date().toISOString();
      const result = db
        .prepare('UPDATE registrations SET status = ?, updated_at = ? WHERE id = ?')
        .run(status, now, id);

      if (result.changes === 0) {
        res.status(404).json({ error: 'Registration not found.' });
        return;
      }

      const updated = db
        .prepare('SELECT * FROM registrations WHERE id = ?')
        .get(id) as unknown as RegistrationRow | undefined;

      res.json({
        registration: updated ? serializeRegistration(updated) : null,
      });
    },
  );

  app.delete(
    '/api/admin/registrations/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '').trim();
      const result = db.prepare('DELETE FROM registrations WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Registration not found.' });
        return;
      }
      res.json({ deleted: true, id });
    },
  );

  app.get('/api/admin/export', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM registrations ORDER BY created_at DESC')
      .all() as unknown as RegistrationRow[];
    const records = rows.map(serializeRegistration);

    const headers = [
      'Registration ID',
      'Team Name',
      'Status',
      'Leader Name',
      'Leader Phone',
      'Division',
      'District',
      'Player 1 Name',
      'Player 1 In-Game Name',
      'Player 1 UID',
      'Player 1 DOB',
      'Player 1 Role',
      'Player 2 Name',
      'Player 2 In-Game Name',
      'Player 2 UID',
      'Player 2 DOB',
      'Player 2 Role',
      'Player 3 Name',
      'Player 3 In-Game Name',
      'Player 3 UID',
      'Player 3 DOB',
      'Player 3 Role',
      'Player 4 Name',
      'Player 4 In-Game Name',
      'Player 4 UID',
      'Player 4 DOB',
      'Player 4 Role',
      'Player 5 Name',
      'Player 5 In-Game Name',
      'Player 5 UID',
      'Player 5 DOB',
      'Player 5 Role',
      'Player 6 Name',
      'Player 6 In-Game Name',
      'Player 6 UID',
      'Player 6 DOB',
      'Player 6 Role',
      'Registered At',
    ];

    const lines = [headers.map(sanitizeCsvCell).join(',')];

    for (const r of records) {
      const rowValues: string[] = [
        r.id,
        r.teamName,
        r.status.toUpperCase(),
        r.leaderName,
        r.leaderPhone,
        r.division,
        r.district,
      ];
      for (let i = 0; i < 6; i += 1) {
        const player = r.players[i];
        rowValues.push(
          player?.playerName ?? '',
          player?.inGameName ?? '',
          player?.uid ?? '',
          player?.dob ?? '',
          player?.role ?? '',
        );
      }
      rowValues.push(r.createdAt);
      lines.push(rowValues.map(sanitizeCsvCell).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="gaming-sobuj-2m-registrations.csv"',
    );
    res.send('\uFEFF' + lines.join('\r\n'));
  });

  app.get('/api/admin/export-json', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM registrations ORDER BY created_at DESC')
      .all() as unknown as RegistrationRow[];
    const records = rows.map(serializeRegistration);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="gaming-sobuj-2m-registrations.json"',
    );
    res.send(
      JSON.stringify(
        {
          tournament: 'GAMING SOBUJ 2M',
          exportedAt: new Date().toISOString(),
          totalTeams: records.length,
          registrations: records,
        },
        null,
        2,
      ),
    );
  });

  app.get(
    '/api/admin/download-project',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      try {
        const rootDir = path.resolve(process.cwd());
        const zipBuffer = createProjectZipBuffer(rootDir);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="gaming-sobuj-2m-website.zip"',
        );
        res.setHeader('Content-Length', String(zipBuffer.length));
        res.send(zipBuffer);
      } catch (err) {
        console.error('Failed to build project zip archive:', err);
        res.status(500).json({ error: 'Could not generate project archive.' });
      }
    },
  );

  app.use(
    '/uploads',
    (_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(UPLOADS_DIR),
  );

  app.get('/api/tutorial-video', (_req: Request, res: Response) => {
    res.json({ video: getTutorialVideoConfig() });
  });

  app.post(
    '/api/admin/tutorial-video/upload',
    requireAdmin,
    express.raw({
      type: [
        'video/mp4',
        'video/x-m4v',
        'video/webm',
        'video/quicktime',
        'application/octet-stream',
      ],
      limit: '100mb',
    }),
    (req: AuthenticatedRequest, res: Response) => {
      const contentType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();

      const originalName = decodeSafeHeader(
        req.headers['x-file-name'],
        'tutorial-video.mp4',
        120,
      );
      const ext = resolveVideoExtension(contentType, originalName);
      if (!ext) {
        res.status(400).json({ error: 'Only MP4, WebM, or MOV video files are supported.' });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Uploaded video file is empty.' });
        return;
      }

      if (req.body.length > 100 * 1024 * 1024) {
        res.status(400).json({ error: 'Video file size must be 100 MB or less.' });
        return;
      }

      const safeFileName = `registration-guide-${crypto.randomUUID()}${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, safeFileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      const title = decodeSafeHeader(
        req.headers['x-video-title'],
        'How to Register Your Squad',
        120,
      );
      const description = decodeSafeHeader(
        req.headers['x-video-description'],
        'Watch this step-by-step video guide to complete your GAMING SOBUJ 2M team registration.',
        300,
      );

      const previous = getTutorialVideoConfig();
      fs.writeFileSync(targetPath, req.body);

      if (previous.sourceType === 'upload' && previous.videoUrl) {
        removeUploadedVideoFile(previous.videoUrl);
      }

      const now = new Date().toISOString();
      const videoUrl = `/uploads/${safeFileName}`;

      db.prepare(
        `INSERT INTO tutorial_video (id, title, description, source_type, video_url, file_name, updated_at)
         VALUES (1, ?, ?, 'upload', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           description = excluded.description,
           source_type = excluded.source_type,
           video_url = excluded.video_url,
           file_name = excluded.file_name,
           updated_at = excluded.updated_at`,
      ).run(title, description, videoUrl, originalName, now);

      res.status(201).json({ video: getTutorialVideoConfig() });
    },
  );

  app.post(
    '/api/admin/tutorial-video/upload-chunk',
    requireAdmin,
    express.raw({
      type: ['application/octet-stream'],
      limit: '12mb',
    }),
    (req: AuthenticatedRequest, res: Response) => {
      const uploadId = String(req.headers['x-upload-id'] || '').trim();
      const chunkIndex = Number(req.headers['x-chunk-index']);
      const totalChunks = Number(req.headers['x-total-chunks']);

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploadId) ||
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        totalChunks < 1 ||
        totalChunks > 25 ||
        chunkIndex < 0 ||
        chunkIndex >= totalChunks
      ) {
        res.status(400).json({ error: 'Invalid upload chunk metadata.' });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Uploaded video chunk is empty.' });
        return;
      }

      const chunkDir = path.resolve(TEMP_CHUNKS_DIR, uploadId);
      if (!chunkDir.startsWith(TEMP_CHUNKS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload session path.' });
        return;
      }

      fs.mkdirSync(chunkDir, { recursive: true });
      const chunkFile = path.resolve(chunkDir, `chunk-${String(chunkIndex).padStart(4, '0')}`);
      if (!chunkFile.startsWith(chunkDir + path.sep)) {
        res.status(400).json({ error: 'Invalid chunk path.' });
        return;
      }

      fs.writeFileSync(chunkFile, req.body);
      res.status(201).json({ received: chunkIndex });
    },
  );

  app.post(
    '/api/admin/tutorial-video/upload-complete',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        uploadId?: unknown;
        totalChunks?: unknown;
        fileName?: unknown;
        contentType?: unknown;
        title?: unknown;
        description?: unknown;
      };

      const uploadId = typeof body?.uploadId === 'string' ? body.uploadId.trim() : '';
      const totalChunks = typeof body?.totalChunks === 'number' ? body.totalChunks : 0;
      const originalName =
        typeof body?.fileName === 'string' && body.fileName.trim()
          ? body.fileName.trim().slice(0, 120)
          : 'tutorial-video.mp4';
      const contentType =
        typeof body?.contentType === 'string' ? body.contentType.trim().toLowerCase() : '';

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uploadId) ||
        !Number.isInteger(totalChunks) ||
        totalChunks < 1 ||
        totalChunks > 25
      ) {
        res.status(400).json({ error: 'Invalid upload completion request.' });
        return;
      }

      const ext = resolveVideoExtension(contentType, originalName);
      if (!ext) {
        res.status(400).json({ error: 'Only MP4, WebM, or MOV video files are supported.' });
        return;
      }

      const chunkDir = path.resolve(TEMP_CHUNKS_DIR, uploadId);
      if (!chunkDir.startsWith(TEMP_CHUNKS_DIR + path.sep) || !fs.existsSync(chunkDir)) {
        res.status(400).json({ error: 'Upload session not found.' });
        return;
      }

      try {
        const buffers: Buffer[] = [];
        let totalSize = 0;
        for (let i = 0; i < totalChunks; i += 1) {
          const chunkFile = path.resolve(chunkDir, `chunk-${String(i).padStart(4, '0')}`);
          if (!chunkFile.startsWith(chunkDir + path.sep) || !fs.existsSync(chunkFile)) {
            res.status(400).json({ error: `Missing upload chunk ${i + 1}.` });
            return;
          }
          const chunkBuf = fs.readFileSync(chunkFile);
          totalSize += chunkBuf.length;
          if (totalSize > 100 * 1024 * 1024) {
            res.status(400).json({ error: 'Video file size must be 100 MB or less.' });
            return;
          }
          buffers.push(chunkBuf);
        }

        const safeFileName = `registration-guide-${crypto.randomUUID()}${ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, safeFileName);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload path.' });
          return;
        }

        const previous = getTutorialVideoConfig();
        fs.writeFileSync(targetPath, Buffer.concat(buffers));

        if (previous.sourceType === 'upload' && previous.videoUrl) {
          removeUploadedVideoFile(previous.videoUrl);
        }

        const title =
          typeof body?.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : 'How to Register Your Squad';
        const description =
          typeof body?.description === 'string' && body.description.trim()
            ? body.description.trim().slice(0, 300)
            : 'Watch this step-by-step video guide to complete your GAMING SOBUJ 2M team registration.';
        const now = new Date().toISOString();
        const videoUrl = `/uploads/${safeFileName}`;

        db.prepare(
          `INSERT INTO tutorial_video (id, title, description, source_type, video_url, file_name, updated_at)
           VALUES (1, ?, ?, 'upload', ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             description = excluded.description,
             source_type = excluded.source_type,
             video_url = excluded.video_url,
             file_name = excluded.file_name,
             updated_at = excluded.updated_at`,
        ).run(title, description, videoUrl, originalName, now);

        res.status(201).json({ video: getTutorialVideoConfig() });
      } finally {
        fs.rmSync(chunkDir, { recursive: true, force: true });
      }
    },
  );

  app.put('/api/admin/tutorial-video', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      title?: unknown;
      description?: unknown;
      videoUrl?: unknown;
    };

    const current = getTutorialVideoConfig();
    const title =
      typeof body?.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : current.title;
    const description =
      typeof body?.description === 'string'
        ? body.description.trim().slice(0, 300)
        : current.description;
    const incomingUrl = typeof body?.videoUrl === 'string' ? body.videoUrl.trim() : '';

    const now = new Date().toISOString();

    if (incomingUrl) {
      if (!isValidHttpsVideoUrl(incomingUrl)) {
        res.status(400).json({
          error: 'Enter a valid HTTPS video or YouTube URL.',
        });
        return;
      }
      if (current.sourceType === 'upload' && current.videoUrl) {
        removeUploadedVideoFile(current.videoUrl);
      }
      db.prepare(
        `INSERT INTO tutorial_video (id, title, description, source_type, video_url, file_name, updated_at)
         VALUES (1, ?, ?, 'url', ?, '', ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           description = excluded.description,
           source_type = excluded.source_type,
           video_url = excluded.video_url,
           file_name = excluded.file_name,
           updated_at = excluded.updated_at`,
      ).run(title, description, incomingUrl, now);

      res.json({ video: getTutorialVideoConfig() });
      return;
    }

    if (current.sourceType === 'none') {
      res.status(400).json({
        error: 'Upload a video file or provide an HTTPS video URL first.',
      });
      return;
    }

    db.prepare('UPDATE tutorial_video SET title = ?, description = ?, updated_at = ? WHERE id = 1').run(
      title,
      description,
      now,
    );

    res.json({ video: getTutorialVideoConfig() });
  });

  app.delete(
    '/api/admin/tutorial-video',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const current = getTutorialVideoConfig();
      if (current.sourceType === 'upload' && current.videoUrl) {
        removeUploadedVideoFile(current.videoUrl);
      }
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO tutorial_video (id, title, description, source_type, video_url, file_name, updated_at)
         VALUES (1, 'How to Register Your Squad', '', 'none', '', '', ?)
         ON CONFLICT(id) DO UPDATE SET
           source_type = 'none',
           video_url = '',
           file_name = '',
           updated_at = excluded.updated_at`,
      ).run(now);

      res.json({ video: getTutorialVideoConfig() });
    },
  );

  // ===========================================================================
  // ADMIN MATCH MANAGEMENT ROUTES (STRICTLY PROTECTED BY requireAdmin)
  // ===========================================================================

  app.get('/api/admin/matches', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(`${MATCH_SELECT_SQL} ORDER BY m.updated_at DESC`)
      .all() as unknown as MatchJoinedRow[];
    res.json({ matches: rows.map(serializeAdminMatch) });
  });

  app.post('/api/admin/matches', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      assignedTeamId?: unknown;
      title?: unknown;
      matchDate?: unknown;
      matchTime?: unknown;
      roomId?: unknown;
      roomPassword?: unknown;
      instructions?: unknown;
      headerLogo?: unknown;
      matchScreenshot?: unknown;
      footerLogo?: unknown;
      status?: unknown;
    };

    const assignedTeamId =
      typeof body?.assignedTeamId === 'string' ? body.assignedTeamId.trim() : '';
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const matchDate = typeof body?.matchDate === 'string' ? body.matchDate.trim() : '';
    const matchTime = typeof body?.matchTime === 'string' ? body.matchTime.trim() : '';
    const roomId = typeof body?.roomId === 'string' ? body.roomId.trim() : '';
    const roomPassword = typeof body?.roomPassword === 'string' ? body.roomPassword.trim() : '';
    const instructions = typeof body?.instructions === 'string' ? body.instructions.trim() : '';
    const headerLogo = typeof body?.headerLogo === 'string' ? body.headerLogo.trim() : '';
    const matchScreenshot =
      typeof body?.matchScreenshot === 'string' ? body.matchScreenshot.trim() : '';
    const footerLogo = typeof body?.footerLogo === 'string' ? body.footerLogo.trim() : '';
    const statusRaw = typeof body?.status === 'string' ? body.status.trim().toLowerCase() : 'draft';

    const teamExists = db
      .prepare('SELECT id FROM registrations WHERE id = ?')
      .get(assignedTeamId) as { id: string } | undefined;
    if (!teamExists) {
      res.status(400).json({ error: 'Select a valid registered team.' });
      return;
    }

    if (title.length < 2 || title.length > 100) {
      res.status(400).json({ error: 'Match title must be between 2 and 100 characters.' });
      return;
    }
    if (!isValidMatchDate(matchDate)) {
      res.status(400).json({ error: 'Enter a valid match date (YYYY-MM-DD).' });
      return;
    }
    if (matchTime.length < 2 || matchTime.length > 24) {
      res.status(400).json({ error: 'Enter a valid match time.' });
      return;
    }
    if (roomId.length < 2 || roomId.length > 60) {
      res.status(400).json({ error: 'Room ID must be between 2 and 60 characters.' });
      return;
    }
    if (roomPassword.length < 1 || roomPassword.length > 60) {
      res.status(400).json({ error: 'Room Password must be between 1 and 60 characters.' });
      return;
    }
    if (instructions.length > 1200) {
      res.status(400).json({ error: 'Match instructions must be 1200 characters or fewer.' });
      return;
    }
    if (!isValidImageDataUrl(headerLogo, 350_000)) {
      res.status(400).json({ error: 'Upload a valid Header Logo image (PNG, JPG, or WebP).' });
      return;
    }
    if (!isValidImageDataUrl(matchScreenshot, 850_000)) {
      res.status(400).json({ error: 'Upload a valid Match Screenshot image (PNG, JPG, or WebP).' });
      return;
    }
    if (!isValidImageDataUrl(footerLogo, 350_000)) {
      res.status(400).json({ error: 'Upload a valid Footer Logo image (PNG, JPG, or WebP).' });
      return;
    }
    if (!isValidMatchStatus(statusRaw)) {
      res.status(400).json({ error: 'Invalid match status.' });
      return;
    }

    const id = `MATCH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO matches (
        id, assigned_team_id, title, match_date, match_time, room_id, room_password,
        instructions, header_logo, match_screenshot, footer_logo, status,
        claimed_at, claimed_by_uid, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?)`,
    ).run(
      id,
      assignedTeamId,
      title,
      matchDate,
      matchTime,
      roomId,
      roomPassword,
      instructions,
      headerLogo,
      matchScreenshot,
      footerLogo,
      statusRaw,
      now,
      now,
    );

    const created = db
      .prepare(`${MATCH_SELECT_SQL} WHERE m.id = ?`)
      .get(id) as unknown as MatchJoinedRow;

    res.status(201).json({ match: serializeAdminMatch(created) });
  });

  app.patch('/api/admin/matches/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM matches WHERE id = ?')
      .get(id) as unknown as
      | {
          id: string;
          assigned_team_id: string;
          title: string;
          match_date: string;
          match_time: string;
          room_id: string;
          room_password: string;
          instructions: string;
          header_logo: string;
          match_screenshot: string;
          footer_logo: string;
          status: MatchStatus;
          claimed_at: string;
          claimed_by_uid: string;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }

    const body = req.body as {
      assignedTeamId?: unknown;
      title?: unknown;
      matchDate?: unknown;
      matchTime?: unknown;
      roomId?: unknown;
      roomPassword?: unknown;
      instructions?: unknown;
      headerLogo?: unknown;
      matchScreenshot?: unknown;
      footerLogo?: unknown;
      status?: unknown;
      resetClaim?: unknown;
    };

    const assignedTeamId =
      typeof body?.assignedTeamId === 'string'
        ? body.assignedTeamId.trim()
        : existing.assigned_team_id;
    const title = typeof body?.title === 'string' ? body.title.trim() : existing.title;
    const matchDate =
      typeof body?.matchDate === 'string' ? body.matchDate.trim() : existing.match_date;
    const matchTime =
      typeof body?.matchTime === 'string' ? body.matchTime.trim() : existing.match_time;
    const roomId = typeof body?.roomId === 'string' ? body.roomId.trim() : existing.room_id;
    const roomPassword =
      typeof body?.roomPassword === 'string' ? body.roomPassword.trim() : existing.room_password;
    const instructions =
      typeof body?.instructions === 'string' ? body.instructions.trim() : existing.instructions;
    const headerLogo =
      typeof body?.headerLogo === 'string' && body.headerLogo.trim()
        ? body.headerLogo.trim()
        : existing.header_logo;
    const matchScreenshot =
      typeof body?.matchScreenshot === 'string' && body.matchScreenshot.trim()
        ? body.matchScreenshot.trim()
        : existing.match_screenshot;
    const footerLogo =
      typeof body?.footerLogo === 'string' && body.footerLogo.trim()
        ? body.footerLogo.trim()
        : existing.footer_logo;
    const statusRaw =
      typeof body?.status === 'string' ? body.status.trim().toLowerCase() : existing.status;

    const teamExists = db
      .prepare('SELECT id FROM registrations WHERE id = ?')
      .get(assignedTeamId) as { id: string } | undefined;
    if (!teamExists) {
      res.status(400).json({ error: 'Assigned team was not found in registrations.' });
      return;
    }

    if (title.length < 2 || title.length > 100) {
      res.status(400).json({ error: 'Match title must be between 2 and 100 characters.' });
      return;
    }
    if (!isValidMatchDate(matchDate)) {
      res.status(400).json({ error: 'Enter a valid match date (YYYY-MM-DD).' });
      return;
    }
    if (matchTime.length < 2 || matchTime.length > 24) {
      res.status(400).json({ error: 'Enter a valid match time.' });
      return;
    }
    if (roomId.length < 2 || roomId.length > 60) {
      res.status(400).json({ error: 'Room ID must be between 2 and 60 characters.' });
      return;
    }
    if (roomPassword.length < 1 || roomPassword.length > 60) {
      res.status(400).json({ error: 'Room Password must be between 1 and 60 characters.' });
      return;
    }
    if (instructions.length > 1200) {
      res.status(400).json({ error: 'Match instructions must be 1200 characters or fewer.' });
      return;
    }
    if (!isValidImageDataUrl(headerLogo, 350_000)) {
      res.status(400).json({ error: 'Invalid Header Logo image.' });
      return;
    }
    if (!isValidImageDataUrl(matchScreenshot, 850_000)) {
      res.status(400).json({ error: 'Invalid Match Screenshot image.' });
      return;
    }
    if (!isValidImageDataUrl(footerLogo, 350_000)) {
      res.status(400).json({ error: 'Invalid Footer Logo image.' });
      return;
    }
    if (!isValidMatchStatus(statusRaw)) {
      res.status(400).json({ error: 'Invalid match status.' });
      return;
    }

    const shouldResetClaim =
      body?.resetClaim === true || assignedTeamId !== existing.assigned_team_id;
    const nextClaimedAt = shouldResetClaim ? '' : existing.claimed_at;
    const nextClaimedByUid = shouldResetClaim ? '' : existing.claimed_by_uid;
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE matches SET
        assigned_team_id = ?,
        title = ?,
        match_date = ?,
        match_time = ?,
        room_id = ?,
        room_password = ?,
        instructions = ?,
        header_logo = ?,
        match_screenshot = ?,
        footer_logo = ?,
        status = ?,
        claimed_at = ?,
        claimed_by_uid = ?,
        updated_at = ?
       WHERE id = ?`,
    ).run(
      assignedTeamId,
      title,
      matchDate,
      matchTime,
      roomId,
      roomPassword,
      instructions,
      headerLogo,
      matchScreenshot,
      footerLogo,
      statusRaw,
      nextClaimedAt,
      nextClaimedByUid,
      now,
      id,
    );

    const updated = db
      .prepare(`${MATCH_SELECT_SQL} WHERE m.id = ?`)
      .get(id) as unknown as MatchJoinedRow;

    res.json({ match: serializeAdminMatch(updated) });
  });

  app.delete('/api/admin/matches/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const result = db.prepare('DELETE FROM matches WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Match not found.' });
      return;
    }
    res.json({ deleted: true, id });
  });

  // ===========================================================================
  // PRIVATE PLAYER AUTHENTICATION & TEAM MATCH CLAIM ROUTES
  // ===========================================================================

  app.post('/api/player/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many verification attempts. Please try again later.' });
      return;
    }

    const body = req.body as {
      registrationId?: unknown;
      leaderPhone?: unknown;
      playerUid?: unknown;
    };

    const registrationId =
      typeof body?.registrationId === 'string' ? body.registrationId.trim().toUpperCase() : '';
    const leaderPhone = typeof body?.leaderPhone === 'string' ? body.leaderPhone.trim() : '';
    const playerUid = typeof body?.playerUid === 'string' ? body.playerUid.trim() : '';

    if (!registrationId || !leaderPhone || !playerUid) {
      res.status(400).json({
        error: 'Team Registration ID, Leader Phone Number, and Your Player UID are required.',
      });
      return;
    }

    const team = db
      .prepare('SELECT * FROM registrations WHERE UPPER(id) = ?')
      .get(registrationId) as unknown as RegistrationRow | undefined;

    if (!team) {
      res.status(401).json({ error: 'Invalid team registration ID, leader phone, or player UID.' });
      return;
    }

    const expectedPhoneDigits = team.leader_phone.replace(/\D/g, '');
    const providedPhoneDigits = leaderPhone.replace(/\D/g, '');
    if (
      !expectedPhoneDigits ||
      !providedPhoneDigits ||
      !timingSafeStringMatch(providedPhoneDigits, expectedPhoneDigits)
    ) {
      res.status(401).json({ error: 'Invalid team registration ID, leader phone, or player UID.' });
      return;
    }

    const normalizedTeam = serializeRegistration(team);
    const matchedPlayer = normalizedTeam.players.find(
      (p) =>
        p.uid.trim().length > 0 &&
        timingSafeStringMatch(p.uid.trim().toLowerCase(), playerUid.toLowerCase()),
    );

    if (!matchedPlayer) {
      res.status(401).json({ error: 'Invalid team registration ID, leader phone, or player UID.' });
      return;
    }

    const token = createPlayerToken(
      normalizedTeam.id,
      matchedPlayer.uid.trim(),
      matchedPlayer.playerName || matchedPlayer.inGameName || matchedPlayer.uid,
    );

    res.json({
      token,
      session: {
        teamId: normalizedTeam.id,
        teamName: normalizedTeam.teamName,
        teamLogo: normalizedTeam.teamLogo,
        division: normalizedTeam.division,
        district: normalizedTeam.district,
        playerUid: matchedPlayer.uid.trim(),
        playerName: matchedPlayer.playerName || matchedPlayer.inGameName || matchedPlayer.uid,
      },
    });
  });

  app.get(
    '/api/player/matches',
    requirePlayer,
    (req: PlayerAuthenticatedRequest, res: Response) => {
      const teamId = req.playerTeamId;
      if (!teamId) {
        res.status(401).json({ error: 'Unauthorized.' });
        return;
      }

      const rows = db
        .prepare(
          `${MATCH_SELECT_SQL}
           WHERE m.assigned_team_id = ? AND m.status IN ('published', 'completed')
           ORDER BY m.match_date ASC, m.match_time ASC`,
        )
        .all(teamId) as unknown as MatchJoinedRow[];

      res.json({ matches: rows.map(serializePlayerMatch) });
    },
  );

  app.post(
    '/api/player/matches/:id/claim',
    requirePlayer,
    (req: PlayerAuthenticatedRequest, res: Response) => {
      const teamId = req.playerTeamId;
      const playerUid = req.playerUid || '';
      const matchId = String(req.params.id || '').trim();

      if (!teamId || !matchId) {
        res.status(401).json({ error: 'Unauthorized.' });
        return;
      }

      const row = db
        .prepare(`${MATCH_SELECT_SQL} WHERE m.id = ? AND m.assigned_team_id = ?`)
        .get(matchId, teamId) as unknown as MatchJoinedRow | undefined;

      if (!row) {
        res.status(404).json({ error: 'Match not found for your team.' });
        return;
      }

      if (row.status !== 'published') {
        res.status(403).json({
          error: 'This match is not currently published for room claiming.',
        });
        return;
      }

      if (!row.claimed_at) {
        const now = new Date().toISOString();
        db.prepare(
          `UPDATE matches
           SET claimed_at = ?, claimed_by_uid = ?, updated_at = ?
           WHERE id = ? AND assigned_team_id = ? AND status = 'published' AND claimed_at = ''`,
        ).run(now, playerUid, now, matchId, teamId);
      }

      const updated = db
        .prepare(`${MATCH_SELECT_SQL} WHERE m.id = ? AND m.assigned_team_id = ?`)
        .get(matchId, teamId) as unknown as MatchJoinedRow;

      res.json({ match: serializePlayerMatch(updated) });
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        res.status(404).json({ error: 'Not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`GAMING SOBUJ 2M server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
