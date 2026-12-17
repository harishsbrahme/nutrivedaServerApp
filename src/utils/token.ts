import JWT from "jsonwebtoken";
import { JWT_SECRET } from "../config/jwt.js";

interface TokenSubject {
    id: number;
    name: string;
    role: string;
}

export const ACCESS_TOKEN_TTL = "1h";
export const REFRESH_TOKEN_TTL = "7d";

/** Signs the access and refresh JWTs used by every Nutriveda client. */
export const generateAuthTokens = (subject: TokenSubject) => {
    const base = { id: subject.id, name: subject.name, role: subject.role };
    return {
        token: JWT.sign({ ...base, type: "access" }, JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL }),
        refreshToken: JWT.sign({ ...base, type: "refresh" }, JWT_SECRET, { expiresIn: REFRESH_TOKEN_TTL }),
    };
};
