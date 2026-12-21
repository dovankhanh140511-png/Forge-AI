import React from 'react';
import { Loader2 } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { EcosystemProvider } from './context/EcosystemContext';
import { AppShell } from './components/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SendToNexusModal } from './components/SendToNexusModal';
import { ToastStack } from './components/ToastStack';
import { DashboardView } from './views/DashboardView';
import { DocumentStudioView } from './views/DocumentStudioView';
import { SlideGeneratorView } from './views/SlideGeneratorView';
import { ReportBuilderView } from './views/ReportBuilderView';
import { QuizMakerView } from './views/QuizMakerView';
import { ContentStudioView } from './views/ContentStudioView';
import { AiEditorView } from './views/AiEditorView';
import { ProjectsView } from './views/ProjectsView';
import { FilesView } from './views/FilesView';
import { EcosystemView } from './views/EcosystemView';
import { SettingsView } from './views/SettingsView';

const WorkspaceRouter: React.FC = () => {
  const { ready, activeModule } = useWorkspace();

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0C0F14] text-slate-500 gap-2.5 text-sm">
        <Loader2 className="w-4 h-4 animate-spin text-[#4F7CFF]" />
        <span>Đang khởi tạo FORGE AI Workspace...</span>
      </div>
    );
  }

  const view = (() => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardView />;
      case 'documents':
        return <DocumentStudioView />;
      case 'slides':
        return <SlideGeneratorView />;
      case 'reports':
        return <ReportBuilderView />;
      case 'quizzes':
        return <QuizMakerView />;
      case 'content':
        return <ContentStudioView />;
      case 'editor':
        return <AiEditorView />;
      case 'projects':
        return <ProjectsView />;
      case 'files':
        return <FilesView />;
      case 'ecosystem':
        return <EcosystemView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  })();

  return (
    <AppShell>
      {view}
      <GlobalSearchModal />
      <SendToNexusModal />
      <ToastStack />
    </AppShell>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <EcosystemProvider>
        <WorkspaceRouter />
      </EcosystemProvider>
    </WorkspaceProvider>
  );
}
