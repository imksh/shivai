import * as FileSystem from 'expo-file-system/legacy';
import { toByteArray, fromByteArray } from 'base64-js';
import { Buffer } from 'buffer';

/**
 * Creates an fs-like object for isomorphic-git backed by expo-file-system.
 */
export const createGitFs = (rootDir: string) => {
  // Ensure rootDir has a trailing slash
  const base = rootDir.endsWith('/') ? rootDir : `${rootDir}/`;

  // Resolves a relative path (e.g. "/.git/HEAD" or "index.js") to an absolute FileSystem URI
  const resolve = (filepath: string) => {
    // isomorphic-git often passes absolute paths starting with '/' when we pass '/' as dir
    const cleaned = filepath.startsWith('/') ? filepath.slice(1) : filepath;
    return `${base}${cleaned}`;
  };

  const promises = {
    readFile: async (filepath: string, opts?: any): Promise<Uint8Array | string> => {
      const uri = resolve(filepath);
      const isUtf8 = typeof opts === 'string' ? opts === 'utf8' : opts?.encoding === 'utf8';
      
      if (isUtf8) {
        return await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
      } else {
        const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
        return Buffer.from(toByteArray(b64));
      }
    },
    writeFile: async (filepath: string, data: Uint8Array | string, opts?: any): Promise<void> => {
      const uri = resolve(filepath);
      if (typeof data === 'string') {
        await FileSystem.writeAsStringAsync(uri, data, { encoding: FileSystem.EncodingType.UTF8 });
      } else {
        const b64 = fromByteArray(data);
        await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
      }
    },
    unlink: async (filepath: string): Promise<void> => {
      const uri = resolve(filepath);
      await FileSystem.deleteAsync(uri, { idempotent: true });
    },
    readdir: async (filepath: string): Promise<string[]> => {
      const uri = resolve(filepath);
      return await FileSystem.readDirectoryAsync(uri);
    },
    mkdir: async (filepath: string): Promise<void> => {
      const uri = resolve(filepath);
      await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
    },
    rmdir: async (filepath: string): Promise<void> => {
      const uri = resolve(filepath);
      await FileSystem.deleteAsync(uri, { idempotent: true });
    },
    stat: async (filepath: string): Promise<any> => {
      const uri = resolve(filepath);
      const info = await FileSystem.getInfoAsync(uri);
      
      if (!info.exists) {
        const err: any = new Error(`ENOENT: no such file or directory, stat '${filepath}'`);
        err.code = 'ENOENT';
        throw err;
      }
      
      return {
        type: info.isDirectory ? 'dir' : 'file',
        mode: info.isDirectory ? 0o40000 | 0o777 : 0o100000 | 0o666,
        size: info.size || 0,
        ino: 0,
        mtimeMs: (info.modificationTime || 0) * 1000,
        ctimeMs: (info.modificationTime || 0) * 1000,
        uid: 1,
        gid: 1,
        dev: 1,
        isDirectory: () => info.isDirectory,
        isFile: () => !info.isDirectory,
        isSymbolicLink: () => false,
      };
    },
    lstat: async (filepath: string): Promise<any> => {
      // expo-file-system does not support symlinks, so lstat is the same as stat
      return promises.stat(filepath);
    },
    readlink: async (filepath: string): Promise<string> => {
      throw new Error("readlink not supported");
    },
    symlink: async (target: string, filepath: string): Promise<void> => {
      throw new Error("symlink not supported");
    }
  };

  return { promises };
};
