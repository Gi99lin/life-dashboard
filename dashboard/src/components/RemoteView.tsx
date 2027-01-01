const REMOTE_URL = 'https://rdp.gigglin.tech/';

interface RemoteViewProps {
  active: boolean;
}

export function RemoteView({ active }: RemoteViewProps) {
  return (
    <section
      className={active ? 'remote-pane' : 'remote-pane remote-pane--hidden'}
      aria-label="Удалённый рабочий стол"
      aria-hidden={!active}
    >
      <iframe
        src={REMOTE_URL}
        className="remote-frame"
        title="Удалённый рабочий стол"
        allow="clipboard-read; clipboard-write"
      />
    </section>
  );
}
