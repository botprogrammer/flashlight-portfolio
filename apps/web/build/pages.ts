import type { Plugin } from 'vite';
import { person, resume, site } from '../src/content.ts';

interface Options { artifact: boolean; hasPdf: boolean; siteUrl: string }

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const entry = (e: { title: string; text: string; link: string }) => `
      <article>
        <h3>${escape(e.title)}</h3>
        <p>${escape(e.text)}</p>${e.link ? `
        <p><a href="${escape(e.link)}">Open ${escape(e.title)}</a></p>` : ''}
      </article>`;

/** Fills the HTML files from src/content.ts at build time, so /resume needs no JavaScript at all. */
export function pages({ artifact, hasPdf, siteUrl }: Options): Plugin {
  const contact = [
    person.email && `<a href="mailto:${escape(person.email)}">${escape(person.email)}</a>`,
    person.github && `<a href="${escape(person.github)}">GitHub</a>`,
    person.linkedin && `<a href="${escape(person.linkedin)}">LinkedIn</a>`,
    hasPdf && '<a href="/resume.pdf">Download PDF</a>',
  ].filter(Boolean).map((a) => `<li>${a}</li>`).join('\n        ');

  const values: Record<string, string> = {
    NAME: escape(person.name),
    ROLE: escape(person.role),
    TITLE: escape(site.title),
    DESCRIPTION: escape(site.description),
    CONTACT: contact,
    WORK: resume.work.map(entry).join(''),
    PROJECTS: resume.projects.map(entry).join(''),
    RESUME_URL: artifact ? 'resume.html' : '/resume',
    HOME_URL: artifact ? 'index.html' : '/',
    SHARE_IMAGE: `${siteUrl}/share.png`,
  };
  return {
    name: 'fill-pages',
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/\{\{(\w+)\}\}/g, (all, k: string) => values[k] ?? all) },
  };
}
