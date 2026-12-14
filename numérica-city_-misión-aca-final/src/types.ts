export type AvatarId = 'explorer' | 'scientist' | 'engineer' | 'analyst';

export interface ActivitySettings {
  isActive: boolean;
  startDate: string;
  durationDays: number;
  endDate: string;
  isExpired: boolean;
  isLocked: boolean;
  teacherEmail: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  fullName: string;
  institutionalCode: string;
  email: string;
  contribution: string;
  avatarId: AvatarId;
  completedCount: number;
}

export interface StudentProfile {
  id: string;
  fullName: string;
  institutionalCode: string;
  email: string;
  groupCode: string;
  avatarId: AvatarId;
  contribution: string;
  posX: number;
  posY: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface CheckpointSubmission {
  id: string;
  studentId: string;
  checkpointId: 1 | 2 | 3 | 4;
  procedureText: string;
  answers: Record<string, string>;
  isValidated: boolean;
  validationScore: number;
  validationNotes: string;
  geogebraImageRef: string;
  geogebraFilename: string;
  excelFilename: string;
  excelFileRef: string;
  excelSummary: string;
  submittedAt: string;
  updatedAt: string;
}

export interface PeerPlayer {
  id: string;
  fullName: string;
  groupCode: string;
  avatarId: AvatarId;
  posX: number;
  posY: number;
  completedCount: number;
}

export interface TeacherStudentRow {
  student: StudentProfile;
  teamMembersCount: number;
  teamMembersNames: string[];
  submissions: CheckpointSubmission[];
  completedCount: number;
  geogebraCount: number;
  excelCount: number;
  rubric: {
    grupal: number;       // max 0.50 (10%)
    entrega: number;      // max 1.00 (20%)
    geogebra: number;     // max 0.75 (15%)
    excel: number;        // max 0.75 (15%)
    procedimiento: number;// max 1.00 (20%)
    precision: number;    // max 1.00 (20%)
    finalGrade: number;   // 1.0 - 5.0
  };
}

export interface CheckpointDefinition {
  id: 1 | 2 | 3 | 4;
  code: string;
  title: string;
  locationName: string;
  methodName: string;
  accentColor: string;
  tileX: number;
  tileY: number;
  problemSummary: string;
  formulaLatexText: string;
  activities: string[];
  evidenceGuide: {
    geogebra: string;
    excel: string;
  };
}
