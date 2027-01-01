import { Buffer } from 'buffer';
import * as FileSystem from 'expo-file-system/legacy';
import * as git from 'isomorphic-git';
import { createGitFs } from './gitFs';

global.Buffer = global.Buffer || Buffer;

const getWorkspaceDir = () => {
  return `${FileSystem.documentDirectory || 'file:///'}workspace/`;
};

export const runGitCommand = async (commandLine: string, logToTerminal: (msg: string) => void) => {
  const rootDir = getWorkspaceDir();
  const fs = createGitFs(rootDir);
  const args = commandLine.trim().split(/\s+/);
  
  if (args[0] !== 'git') {
    logToTerminal(`Command not found: ${args[0]}`);
    return;
  }

  const cmd = args[1];

  try {
    switch (cmd) {
      case 'init': {
        await git.init({ fs, dir: '/' });
        logToTerminal('Initialized empty Git repository in ' + rootDir);
        break;
      }
      
      case 'status': {
        const statusMatrix = await git.statusMatrix({ fs, dir: '/' });
        if (statusMatrix.length === 0) {
          logToTerminal('nothing to commit, working tree clean');
          return;
        }
        
        let modified: string[] = [];
        let added: string[] = [];
        let deleted: string[] = [];
        let untracked: string[] = [];

        for (const row of statusMatrix) {
          const filepath = row[0];
          const head = row[1];
          const workdir = row[2];
          const stage = row[3];

          if (head === 0 && workdir === 2 && stage === 0) untracked.push(filepath);
          if (head === 1 && workdir === 2 && stage === 1) modified.push(filepath);
          if (head === 1 && workdir === 0 && stage === 1) deleted.push(filepath);
          if (head === 0 && workdir === 2 && stage === 2) added.push(filepath);
          if (head === 1 && workdir === 2 && stage === 2) modified.push(filepath); // staged modified
        }

        if (added.length) logToTerminal('Added: \n' + added.map(f => `  ${f}`).join('\n'));
        if (modified.length) logToTerminal('Modified: \n' + modified.map(f => `  ${f}`).join('\n'));
        if (deleted.length) logToTerminal('Deleted: \n' + deleted.map(f => `  ${f}`).join('\n'));
        if (untracked.length) logToTerminal('Untracked files: \n' + untracked.map(f => `  ${f}`).join('\n'));
        break;
      }
      
      case 'add': {
        const target = args[2];
        if (!target) {
          logToTerminal('Nothing specified, nothing added.');
          break;
        }
        
        if (target === '.') {
          const statusMatrix = await git.statusMatrix({ fs, dir: '/' });
          for (const row of statusMatrix) {
            const filepath = row[0];
            const workdir = row[2];
            
            if (workdir === 0) {
               await git.remove({ fs, dir: '/', filepath });
            } else if (workdir === 2) {
               await git.add({ fs, dir: '/', filepath });
            }
          }
          logToTerminal('Added all changes to staging area.');
        } else {
          await git.add({ fs, dir: '/', filepath: target });
          logToTerminal(`Added ${target}`);
        }
        break;
      }
      
      case 'commit': {
        const mFlagIndex = args.indexOf('-m');
        if (mFlagIndex === -1 || !args[mFlagIndex + 1]) {
          logToTerminal('Error: Please provide a commit message with -m "your message"');
          break;
        }
        // Very basic parsing for commit message
        const message = commandLine.substring(commandLine.indexOf('-m') + 2).trim().replace(/^["']|["']$/g, '');
        
        const sha = await git.commit({
          fs,
          dir: '/',
          message,
          author: { name: 'ShivAi User', email: 'user@shivai.local' }
        });
        
        logToTerminal(`[main ${sha.substring(0, 7)}] ${message}`);
        break;
      }
      
      case 'log': {
        const commits = await git.log({ fs, dir: '/', depth: 5 });
        for (const commit of commits) {
          logToTerminal(`commit ${commit.oid}`);
          logToTerminal(`Author: ${commit.commit.author.name} <${commit.commit.author.email}>`);
          logToTerminal(`\n    ${commit.commit.message}\n`);
        }
        break;
      }

      default:
        logToTerminal(`git ${cmd} is not fully supported yet in this sandbox.`);
    }
  } catch (err: any) {
    logToTerminal(`Git Error: ${err.message}`);
  }
};
