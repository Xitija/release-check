import { Header } from "../components";
import { ServerModePanel } from "./server-mode-panel";

export default function AdminPage() {
  return <><Header /><main className="panel admin-panel"><div className="panel-toolbar"><span className="toolbar-current">Server settings</span></div><ServerModePanel /></main><footer className="footnote">Choose which GraphQL service handles release data.</footer></>;
}
