import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type KeyObject,
  constants,
  createPrivateKey,
  generateKeyPairSync,
  privateDecrypt,
} from 'node:crypto';
import { RedisService } from '../../redis/redis.service.js';

export const AUTH_RSA_KEYPAIR_REDIS_KEY = 'auth:rsa:keypair';
const RSA_MODULUS_LENGTH = 2048;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

interface StoredKeyPair {
  publicKey: string;
  privateKey: string;
}

export interface DecryptPasswordOptions {
  minLength?: number;
  maxLength?: number;
  fieldName?: string;
}

function generateRsaKeyPair(): StoredKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: RSA_MODULUS_LENGTH,
    publicExponent: 0x10001,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });
  return { publicKey, privateKey };
}

function parseKeyPairJson(raw: string): StoredKeyPair {
  const parsed = JSON.parse(raw) as Partial<StoredKeyPair>;
  if (
    typeof parsed.publicKey !== 'string' ||
    typeof parsed.privateKey !== 'string'
  ) {
    throw new Error('Invalid RSA keypair format in Redis');
  }
  return {
    publicKey: parsed.publicKey,
    privateKey: parsed.privateKey,
  };
}

@Injectable()
export class PasswordCryptoService {
  private cachedPrivatePem: string | null = null;
  private cachedPrivateKey: KeyObject | null = null;

  constructor(private readonly redisService: RedisService) {}

  private getPrivateKeyObject(privatePem: string): KeyObject {
    if (this.cachedPrivatePem === privatePem && this.cachedPrivateKey) {
      return this.cachedPrivateKey;
    }
    const keyObject = createPrivateKey(privatePem);
    this.cachedPrivatePem = privatePem;
    this.cachedPrivateKey = keyObject;
    return keyObject;
  }

  async getKeyPair(): Promise<StoredKeyPair> {
    const raw = await this.redisService.get(AUTH_RSA_KEYPAIR_REDIS_KEY);
    if (raw) {
      return parseKeyPairJson(raw);
    }

    const generated = generateRsaKeyPair();
    const payload = JSON.stringify(generated);
    const created = await this.redisService.setNx(
      AUTH_RSA_KEYPAIR_REDIS_KEY,
      payload,
    );
    if (created) {
      return generated;
    }

    const existing = await this.redisService.get(AUTH_RSA_KEYPAIR_REDIS_KEY);
    if (existing) {
      return parseKeyPairJson(existing);
    }
    return generated;
  }

  async getPublicKey(): Promise<string> {
    const { publicKey } = await this.getKeyPair();
    return publicKey;
  }

  async decryptPassword(
    ciphertext: string,
    options: DecryptPasswordOptions = {},
  ): Promise<string> {
    const { minLength = 6, maxLength = 128, fieldName = '密码' } = options;

    let plainPassword: string;
    try {
      const trimmed = ciphertext.trim();
      if (!trimmed || trimmed.length % 4 !== 0 || !BASE64_PATTERN.test(trimmed)) {
        throw new Error('Invalid base64 ciphertext');
      }
      const { privateKey } = await this.getKeyPair();
      const privateKeyObj = this.getPrivateKeyObject(privateKey);
      const decrypted = privateDecrypt(
        {
          key: privateKeyObj,
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(trimmed, 'base64'),
      );
      plainPassword = decrypted.toString('utf8');
    } catch {
      throw new BadRequestException('密码解密失败，请刷新页面后重试');
    }

    if (plainPassword.length < minLength || plainPassword.length > maxLength) {
      throw new BadRequestException(
        `${fieldName}长度必须在${minLength}到${maxLength}之间`,
      );
    }

    return plainPassword;
  }
}
