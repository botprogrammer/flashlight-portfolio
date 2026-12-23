/**
 * Everything the site says about Pranav lives here.
 * Leave a link as '' to hide its button. To add the PDF, drop it in as public/resume.pdf.
 */
import type { ObjectId } from '@flashlight/shared';

export const person = {
  name: 'Pranav Goswami',
  role: 'Software engineer',
  email: 'p03goswami@gmail.com',
  github: 'https://github.com/botprogrammer',
  linkedin: 'https://linkedin.com/in/p03goswami',
};

/** Use this in place of a web address to open the plain resume page. */
export const RESUME_PAGE = 'resume-page';

export interface Discovery {
  /** What the object is, for people using a screen reader. */
  object: string;
  title: string;
  text: string;
  link: string;
  linkLabel: string;
}

export const discoveries: Record<ObjectId, Discovery> = {
  monitor: {
    object: 'Monitor on the desk',
    title: 'Trade Replay',
    text: 'Replay your trades like a film and see what your bad habits cost you.',
    link: '',
    linkLabel: 'Open Trade Replay',
  },
  chess: {
    object: 'Chess piece on the shelf',
    title: 'Checkmate 3D',
    text: 'Real-time multiplayer 3D chess in the browser.',
    link: 'https://checkmate3d.onrender.com/',
    linkLabel: 'Play Checkmate 3D',
  },
  poster: {
    object: 'Framed travel poster',
    title: 'Royal Brothers',
    text: 'Cut page load time by about half on a booking platform with 1M+ monthly users.',
    link: '',
    linkLabel: 'Visit Royal Brothers',
  },
  drawer: {
    object: 'Half-open drawer',
    title: 'Resume',
    text: 'At Tekion, led 4 engineers building the frontend of an integrations platform for dealers and carmakers.',
    link: RESUME_PAGE,
    linkLabel: 'Read the resume',
  },
};

/** The same facts, arranged for the plain page. */
export const resume = {
  work: [
    { title: 'Tekion', text: 'Led 4 engineers building the frontend of an integrations platform for dealers and carmakers.', link: '' },
    { title: discoveries.poster.title, text: discoveries.poster.text, link: discoveries.poster.link },
  ],
  projects: [
    { title: discoveries.monitor.title, text: discoveries.monitor.text, link: discoveries.monitor.link },
    { title: discoveries.chess.title, text: discoveries.chess.text, link: discoveries.chess.link },
  ],
};

export const secretNote = 'You’re curious. We’d get along.';

export const site = {
  title: 'Pranav Goswami, software engineer',
  description: 'A dark room, and your phone is the flashlight. Point it around to find Pranav Goswami’s work.',
};
