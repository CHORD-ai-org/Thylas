/// <reference types="node" />
/**
 * The one API router, shared by the Vite plugin and the standalone host
 * (P1-1, P1-4, P1-5, P1-6, P1-7). A path that is not under `/api/` is handed
 * to `next()` so Vite can serve the SPA; the standalone host passes a final 404.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AI_CONFIG_PATH,
  AI_PATH,
  AI_STATUS_PATH,
  AI_STREAM_PATH,
  AI_TEST_PATH,
  failure,
} from '../src/lib/ai.ts';
import { CHAT_STATE_PATH } from '../src/lib/chat.ts';
import { CONVERSATIONS_PATH } from '../src/lib/conversations.ts';
import { BOARDS_PATH } from '../src/lib/boards.ts';
import { FILES_PATH } from '../src/lib/files.ts';
import { COWORKERS_PATH } from '../src/lib/coworkers.ts';
import { PROJECTS_PATH } from '../src/lib/projects.ts';
import { SESSION_PATH } from '../src/lib/session.ts';
import { PROFILE_PATH } from '../src/lib/profile.ts';
import { USER_PATH } from '../src/lib/user.ts';
import { INTEGRATIONS_PATH } from '../src/lib/integrations.ts';
import { createAiHandlers } from './ai-handler.ts';
import { createRuntimeAiStore } from './ai/runtimeConfig.ts';
import type { ServerConfig } from './config.ts';
import { sendJson } from './http.ts';
import { createDb } from './persistence/client.ts';
import { createBoardsRouter } from './routes/boards.ts';
import { createChatRouter } from './routes/chat.ts';
import { createCoworkersRouter } from './routes/coworkers.ts';
import { createCoworkerAvatarRouter } from './routes/coworkerAvatar.ts';
import { createConversationRouter } from './routes/conversations.ts';
import { createFilesRouter } from './routes/files.ts';
import { createProjectsRouter } from './routes/projects.ts';
import { createDefaultProfileRouter } from './routes/profile.ts';
import { createDefaultUserRouter } from './routes/user.ts';
import { createDefaultIntegrationsRouter } from './routes/integrations.ts';
import { createSessionHandler } from './session/handler.ts';
import { createSessionSource } from './session/source.ts';
import { createLocalStorage } from './storage/local.ts';

export type ApiRouter = (
  req: IncomingMessage,
  res: ServerResponse,
  next?: (err?: unknown) => void,
) => void;

export function createApiRouter(config: ServerConfig): ApiRouter {
  const runtimeAiStore = createRuntimeAiStore(config);
  const ai = createAiHandlers(config, { runtimeStore: runtimeAiStore });
  const sessionSource = createSessionSource(config);
  const session = createSessionHandler(sessionSource);
  const db = createDb(config);
  const conversations = createConversationRouter(db, sessionSource);
  const files = createFilesRouter(db, createLocalStorage(config), sessionSource);
  const boards = createBoardsRouter(db, sessionSource);
  const projects = createProjectsRouter(db, sessionSource);
  const coworkers = createCoworkersRouter(db, sessionSource);
  const coworkerAvatar = createCoworkerAvatarRouter(config, sessionSource);
  const chat = createChatRouter(db, sessionSource);
  const profile = createDefaultProfileRouter(config, sessionSource);
  const user = createDefaultUserRouter(config, sessionSource);
  const integrations = createDefaultIntegrationsRouter(config, sessionSource);

  return (req, res, next) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;

    if (path === AI_STATUS_PATH) return ai.status(req, res);
    if (path === AI_CONFIG_PATH) return ai.config(req, res);
    if (path === AI_TEST_PATH) return ai.test(req, res);
    if (path === AI_STREAM_PATH) return ai.stream(req, res);
    if (path === AI_PATH) return ai.completion(req, res);
    if (path === SESSION_PATH) return session(req, res);
    if (path === USER_PATH) return user(req, res, path);
    if (path === INTEGRATIONS_PATH || path.startsWith(`${INTEGRATIONS_PATH}/`)) {
      return integrations(req, res, path);
    }
    if (path === PROFILE_PATH || path.startsWith(`${PROFILE_PATH}/`)) {
      return profile(req, res, path);
    }
    if (path === CHAT_STATE_PATH) return chat(req, res, path);
    if (path === CONVERSATIONS_PATH || path.startsWith(`${CONVERSATIONS_PATH}/`)) {
      return conversations(req, res, path);
    }
    if (path === BOARDS_PATH || path.startsWith(`${BOARDS_PATH}/`)) {
      return boards(req, res, path);
    }
    if (path === FILES_PATH || path.startsWith(`${FILES_PATH}/`)) {
      return files(req, res, path);
    }
    if (path === PROJECTS_PATH || path.startsWith(`${PROJECTS_PATH}/`)) {
      return projects(req, res, path);
    }
    if (path === COWORKERS_PATH || path.startsWith(`${COWORKERS_PATH}/`)) {
      if (coworkerAvatar(req, res, path)) return;
      return coworkers(req, res, path);
    }
    if (path.startsWith('/api/')) {
      sendJson(res, 404, failure('contract', 'Unknown API path.'));
      return;
    }
    next?.();
  };
}
