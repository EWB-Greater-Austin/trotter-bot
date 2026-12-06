import { createHandler } from "@vercel/slack-bolt";
import { createSlackApp } from "../../src/runtime.js";

const { app, receiver } = createSlackApp();
const handler = createHandler(app, receiver);

/** Slack sends every event, button click, modal submit, and slash command here. */
export const POST = (request: Request) => handler(request);
