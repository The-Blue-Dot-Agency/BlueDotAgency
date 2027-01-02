import {toolIcons} from './content.js';

// Inline icons (24px grid, stroke unless noted).
const paths = {
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  refresh: 'M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  calendar: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM4 10h16M8 3v4M16 3v4',
  chevron: 'M6 9l6 6 6-6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
};
const filled = {
  star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9Z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7Z',
  hourglass: 'M6 2h12v5l-4 5 4 5v5H6v-5l4-5-4-5Zm2 2v2.3L12 11l4-4.7V4Z',
};

export function Icon({name, size = 16, className}) {
  const solid = filled[name];
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill={solid ? 'currentColor' : 'none'}
      stroke={solid ? 'none' : 'currentColor'}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={solid || paths[name]} />
    </svg>
  );
}

function Panel({title, sub, children, className = ''}) {
  return (
    <div className={`bd-panel ${className}`}>
      <div className="bd-panel-inner">
        <strong>{title}</strong>
        <small>{sub}</small>
        <hr />
        {children}
      </div>
    </div>
  );
}

const auditRows = [
  ['link', 'Bottlenecks', '15+ issues found'],
  ['refresh', null, '85% repeated tasks', 60],
  ['chat', 'Communication Gaps', 'Needs to be automated'],
  ['clock', null, 'Time consumption', 40],
  ['calendar', 'Missed Deadlines', '30% Missed Deadlines'],
];

export function AuditPanel() {
  return (
    <Panel title="Analyzing Workflow" sub="To get an idea of what can be automated" className="bd-fade">
      <ul className="bd-audit">
        {auditRows.map(([icon, label, text, bar]) => (
          <li key={text}>
            <span className="bd-icon-dot">
              <Icon name={icon} size={15} />
            </span>
            <div>
              {label && <small>{label}</small>}
              <span>{text}</span>
              {bar && (
                <i className="bd-bar">
                  <b style={{width: `${bar}%`}} />
                </i>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const integrationGroups = [
  ['Project Management', 'Sync tasks and updates with project management tools.', toolIcons.projects],
  ['Team Communication', 'Share workflow updates directly in chat apps.', toolIcons.chat],
  ['Sales Tools', 'Streamline your sales pipeline with AI.', toolIcons.sales],
  ['Customer Support', 'Automation to your customer chat systems.', toolIcons.support],
];

export function IntegrationsPanel() {
  return (
    <Panel title="Integrations" sub="Seamlessly integrates with your tools" className="bd-fade">
      <div className="bd-integrations-clip">
        <div className="bd-integrations">
          {[...integrationGroups, ...integrationGroups].map(([title, sub, icons], i) => (
            <div key={i}>
              <strong>{title}</strong>
              <small>{sub}</small>
              <div className="bd-tool-row">
                {icons.map((src, j) => (
                  <img key={j} src={src} alt="" width="16" height="16" loading="lazy" />
                ))}
                <span className="bd-chip">+ Request more</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

const updateMonths = [
  {
    title: 'July 2025 update',
    sub: 'List of updates we made in July.',
    items: [
      ['new', 'Slack integration is now available'],
      ['new', 'Dark mode is now available'],
      ['improved', '30% Faster Loading'],
      ['new', 'Bottleneck Detection added'],
      ['new', 'Better Calendar Sync'],
      ['improved', 'AI deadline insights'],
      ['fixed', '2FA Security Fixes'],
    ],
  },
  {
    title: 'Sep 2025 update',
    sub: 'List of updates we made in Sep.',
    items: [
      ['new', 'Added email automation'],
      ['fixed', 'Supports larger datasets'],
      ['improved', 'UI bugs on mobile dashboard'],
      ['new', 'Quick start onboarding'],
      ['fixed', 'Response time on AI chat reduced by 30%'],
      ['new', 'Stripe integration for automated billing'],
    ],
  },
];

export function UpdatesPanel() {
  return (
    <Panel title="Updates" sub="keep functions runs smoothly" className="bd-fade">
      <div className="bd-legend">
        <span className="new">New</span>
        <span className="improved">Improved</span>
        <span className="fixed">Fixed</span>
        <span className="bd-legend-arrows">
          <Icon name="arrowLeft" size={10} />
          <Icon name="arrowRight" size={10} />
        </span>
      </div>
      <div className="bd-updates-stack">
        {updateMonths.map((month) => (
          <div key={month.title} className="bd-updates">
            <strong>{month.title}</strong>
            <small>{month.sub}</small>
            <ul>
              {month.items.map(([kind, text]) => (
                <li key={text} className={kind}>
                  {text}
                  <Icon name="external" size={9} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}
