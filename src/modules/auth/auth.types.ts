export interface TokenPayload {
  id: number;
  username: string;
}

export interface CurrentUserInfo {
  id: number;
  username: string;
  token: string;
}
