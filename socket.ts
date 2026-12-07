import { io } from 'socket.io-client';
import { LANGUE } from './traduction';

/**
 * Connexion unique au serveur de jeu (même adresse que le site). La langue sert aux messages du serveur.
 *
 * Elle s'ouvre par de simples requêtes web, qui passent partout, puis passe en WebSocket dès que le réseau le permet.
 * En WebSocket d'abord, un appareil dont le réseau (ou le navigateur) bloque les WebSockets restait bloqué sur le logo
 * avec « Connexion perdue » : le client ne se repliait jamais sur les requêtes web.
 */
export const socket = io({ transports: ['polling', 'websocket'], tryAllTransports: true, auth: { langue: LANGUE } });
