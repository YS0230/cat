import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { GameApp } from './game/core/gameApp.ts';
import { App } from './ui/App.tsx';
import './ui/styles.css';

new GameApp(document.getElementById('game') as HTMLCanvasElement);
createRoot(document.getElementById('ui') as HTMLElement).render(createElement(App));
