import { promises as fs } from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

class StorageService {
  constructor() {
    this.runId = process.env.EXPERIMENT_RUN_ID || 'default';
    this.rootPrefix = `runs/${this.runId}/course-v11-enhanced`;
    this.localRoot = process.env.LOCAL_STORAGE_DIR || path.resolve(process.cwd(), 'data');
    this.forceLocal = process.env.USE_LOCAL_STORAGE === '1' || process.env.NODE_ENV === 'test';
    this._store = null;
  }
  async blobStore() {
    if (this.forceLocal) return null;
    if (this._store) return this._store;
    const name = process.env.BLOB_STORE_NAME;
    if (!name) {
      if (process.env.NODE_ENV !== 'production') return null;
      throw new Error('BLOB_STORE_NAME environment variable is required');
    }
    const { getStore } = await import('@edgeone/pages-blob');
    this._store = getStore({ name, consistency: 'strong' });
    return this._store;
  }
  fullKey(key) { return `${this.rootPrefix}/${String(key).replace(/^\/+/, '')}`; }
  localPath(key) { return path.join(this.localRoot, ...this.fullKey(key).split('/')); }
  async putObject(key, content) {
    const store = await this.blobStore();
    if (store) {
      let value = content;
      if (Buffer.isBuffer(content)) value = content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength);
      await store.set(this.fullKey(key), value); return;
    }
    const target = this.localPath(key); await fs.mkdir(path.dirname(target), { recursive: true });
    const temp=target+'.tmp-'+randomUUID();
    try{await fs.writeFile(temp, Buffer.isBuffer(content) ? content : String(content));await fs.rename(temp,target);}finally{await fs.unlink(temp).catch(()=>{});}
  }
  async getObject(key) {
    const store = await this.blobStore();
    if (store) {
      try { return (await store.get(this.fullKey(key), { type: 'text' })) ?? null; }
      catch (err) { if (/not found/i.test(err?.message || '')) return null; throw err; }
    }
    try { return await fs.readFile(this.localPath(key), 'utf8'); }
    catch (err) { if (err.code === 'ENOENT') return null; throw err; }
  }
  async getObjectBuffer(key) {
    const store = await this.blobStore();
    if (store) {
      try { const value = await store.get(this.fullKey(key), { type: 'arrayBuffer' }); return value == null ? null : Buffer.from(value); }
      catch (err) { if (/not found/i.test(err?.message || '')) return null; throw err; }
    }
    try { return await fs.readFile(this.localPath(key)); }
    catch (err) { if (err.code === 'ENOENT') return null; throw err; }
  }
  async deleteObject(key) {
    const store = await this.blobStore();
    if (store) { try { await store.delete(this.fullKey(key)); } catch (_) {} return; }
    try { await fs.unlink(this.localPath(key)); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  async listObjects(prefix = '', limit = 10000) {
    const store = await this.blobStore();
    if (store) {
      const result = await store.list({ prefix: this.fullKey(prefix), limit, consistency: 'strong' });
      if(!result||!Array.isArray(result.blobs))throw new Error('Blob list returned an invalid result');
      if(result.cursor || result.blobs.length>=limit)throw new Error('Blob list may be truncated: split the query into smaller prefixes');
      const root = `${this.rootPrefix}/`;
      if(result.blobs.some(item=>typeof item.key!=='string'||!item.key.startsWith(root)))throw new Error('Blob returned an unexpected storage prefix');
      return result.blobs.map(item => ({ ...item, key: item.key.slice(root.length) }));
    }
    const rootDir = this.localPath(prefix); const results = []; const base = path.join(this.localRoot, ...this.rootPrefix.split('/'));
    const walk = async dir => {
      let entries; try { entries = await fs.readdir(dir, { withFileTypes: true }); }
      catch (err) { if (err.code === 'ENOENT') return; throw err; }
      for (const entry of entries) {
        if(results.length>=limit) return;
        if(entry.name.includes('.tmp-'))continue;
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(p); else {
          results.push({ key: path.relative(base, p).split(path.sep).join('/') });
          if (results.length >= limit) return;
        }
      }
    };
    await walk(rootDir); if(results.length>=limit)throw new Error('Local list may be truncated: split the query into smaller prefixes');return results;
  }
  async deletePrefix(prefix) { for (const row of await this.listObjects(prefix)) await this.deleteObject(row.key); }
  // Read-only diagnostic: searches object metadata without copying or deleting data.
  async discoverRunPrefixes(limit=1600){
    const store=await this.blobStore();
    if(!store) return {mode:'local',prefixes:[this.rootPrefix],note:'本地文件不代表腾讯云线上数据'};
    const reply=await store.list({prefix:'runs/',limit,consistency:'strong'});
    const rows=reply?.blobs||[],found={};
    for(const item of rows){const m=String(item.key||'').match(/^(runs\/[^/]+\/[^/]+)\//);if(m)found[m[1]]=(found[m[1]]||0)+1;}
    return {prefixes:Object.entries(found).map(([prefix,visible_object_count])=>({prefix,visible_object_count})),listed:rows.length,list_capped:rows.length>=limit};
  }
  describe() {
    return {
      run_id: this.runId,
      root_prefix: this.rootPrefix,
      blob_store_name: process.env.BLOB_STORE_NAME || '',
      storage_mode: this.forceLocal || (!process.env.BLOB_STORE_NAME&&process.env.NODE_ENV!=='production') ? 'local' : 'blob',
    };
  }
}
export const storageService = new StorageService();
