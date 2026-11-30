import { createHash } from "node:crypto";
import { Firestore } from "@google-cloud/firestore";
import { MemoryCache } from "./memory.js";
import type { CacheStore } from "./store.js";

interface PriceDocument {
  key: string;
  payload: string;
  expiresAt: number;
  updatedAt: number;
}

/**
 * Memória quente do processo mais o último preço persistido no Firestore.
 * Em produção o Cloud Run escala a zero; a instância nova lê o documento
 * enquanto ele ainda estiver dentro do TTL. `peek` devolve o documento
 * mesmo vencido, para um fallback se a API do Data Project falhar.
 * O emulador local é o cliente oficial: defina FIRESTORE_EMULATOR_HOST.
 */
export class FirestoreCache implements CacheStore {
  private readonly memory = new MemoryCache();
  private readonly db: Firestore;

  constructor(
    private readonly collection: string,
    projectId?: string,
  ) {
    this.db = new Firestore({
      projectId: projectId ?? "albion-local",
      preferRest: true,
    });
  }

  async get(key: string): Promise<string | null> {
    const hot = await this.memory.get(key);
    if (hot) {
      return hot;
    }
    const stored = await this.read(key);
    if (!stored || stored.expiresAt <= Date.now()) {
      return null;
    }
    const ttlSeconds = Math.max(1, Math.ceil((stored.expiresAt - Date.now()) / 1000));
    await this.memory.set(key, stored.payload, ttlSeconds);
    return stored.payload;
  }

  async peek(key: string): Promise<string | null> {
    const hot = await this.memory.peek(key);
    if (hot) {
      return hot;
    }
    const stored = await this.read(key);
    return stored?.payload ?? null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.memory.set(key, value, ttlSeconds);
    const document: PriceDocument = {
      key,
      payload: value,
      expiresAt: Date.now() + ttlSeconds * 1000,
      updatedAt: Date.now(),
    };
    await this.db.collection(this.collection).doc(this.docId(key)).set(document);
  }

  private async read(key: string): Promise<PriceDocument | null> {
    const snapshot = await this.db.collection(this.collection).doc(this.docId(key)).get();
    if (!snapshot.exists) {
      return null;
    }
    return snapshot.data() as PriceDocument;
  }

  private docId(key: string): string {
    return createHash("sha256").update(key).digest("hex");
  }
}
