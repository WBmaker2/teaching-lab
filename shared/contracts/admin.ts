/** 관리자 페이지에 표시하는 선생님 계정 한 줄. */
export interface AdminTeacherEntry {
  email: string;
  /** teacherAllowlist 문서의 active 값. */
  active: boolean;
  /** admin=마스터/관리자, teacher=선생님 프로필 있음, none=아직 로그인 전. */
  role: 'admin' | 'teacher' | 'none';
  displayName?: string;
  classroomName?: string;
  note?: string;
  /** 마지막 프로필/허용 목록 갱신 시각(ISO). */
  updatedAt?: string | null;
  /** 현재 로그인한 관리자 본인인지. */
  isSelf: boolean;
}

export interface AdminListTeachersResponse {
  entries: AdminTeacherEntry[];
}

export interface AdminAddTeacherRequest {
  email: string;
}

export interface AdminAddTeacherResponse {
  email: string;
  created: boolean;
}

export interface AdminSetTeacherActiveRequest {
  email: string;
  active: boolean;
}

export interface AdminSetTeacherActiveResponse {
  email: string;
  active: boolean;
}

export interface AdminRemoveTeacherRequest {
  email: string;
}

export interface AdminRemoveTeacherResponse {
  email: string;
  removed: boolean;
}
