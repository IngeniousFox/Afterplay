// Constantes del conector sin dependencias: las usan el puente y el motor
// local, que no deben arrastrar el SDK de MCP al arranque del main (solo lo
// carga `manager.ts` con un import dinámico al arrancar el conector).

/** Nombre del servidor MCP: las herramientas se llaman `mcp__afterplay__<tool>`. */
export const CONNECTOR_NAME = 'afterplay';
export const CONNECTOR_VERSION = '1.0.0';
/** Lo primero que manda el puente, seguido del secreto y un salto de línea. */
export const HANDSHAKE_PREFIX = 'AFTERPLAY-TALK ';
