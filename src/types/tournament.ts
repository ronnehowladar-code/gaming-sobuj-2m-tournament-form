export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export const PLAYER_ROLES = [
  'IGL (In-Game Leader)',
  'Rusher',
  'Sniper',
  'Assaulter',
  'Support',
  'Flanker',
  'All-Rounder',
] as const;

export type PlayerRole = (typeof PLAYER_ROLES)[number];

export interface PlayerEntry {
  slot?: number;
  playerName: string;
  inGameName: string;
  uid: string;
  dob: string;
  role: string;
}

export interface TeamRegistrationPayload {
  teamName: string;
  teamLogo: string;
  leaderName: string;
  leaderPhone: string;
  division: string;
  district: string;
  players: PlayerEntry[];
  confirmed: boolean;
}

export interface TeamRegistrationRecord {
  id: string;
  teamName: string;
  teamLogo: string;
  leaderName: string;
  leaderPhone: string;
  division: string;
  district: string;
  players: PlayerEntry[];
  status: RegistrationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStatusResponse {
  configured: boolean;
  source: 'env' | 'database' | 'none';
}

export interface TutorialVideoConfig {
  title: string;
  description: string;
  sourceType: 'upload' | 'url' | 'none';
  videoUrl: string;
  fileName: string;
  updatedAt: string;
}

export type MatchStatus = 'draft' | 'pending' | 'published' | 'completed';

export interface AdminMatchRecord {
  id: string;
  assignedTeamId: string;
  assignedTeamName: string;
  assignedTeamLogo: string;
  assignedDivision: string;
  assignedDistrict: string;
  title: string;
  matchDate: string;
  matchTime: string;
  roomId: string;
  roomPassword: string;
  instructions: string;
  headerLogo: string;
  matchScreenshot: string;
  footerLogo: string;
  status: MatchStatus;
  claimedAt: string;
  claimedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerMatchView {
  id: string;
  assignedTeamId: string;
  assignedTeamName: string;
  title: string;
  matchDate: string;
  matchTime: string;
  instructions: string;
  headerLogo: string;
  matchScreenshot: string;
  footerLogo: string;
  status: 'published' | 'completed';
  claimed: boolean;
  claimedAt: string;
  claimedByUid: string;
  roomId: string;
  roomPassword: string;
  updatedAt: string;
}

export interface PlayerSessionInfo {
  teamId: string;
  teamName: string;
  teamLogo: string;
  division: string;
  district: string;
  playerUid: string;
  playerName: string;
}

