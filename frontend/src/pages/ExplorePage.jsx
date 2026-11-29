import { useState } from 'react';
import { ArrowLeft, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import ThemeToggle from '../components/ThemeToggle';
import customerExample from '../assets/customer-example.png';
import voiceCommandFlow from '../assets/voice-command-flow.png';
import systemArchitecture from '../assets/system-architecture.png';
import './ExplorePage.css';

const diagrams = {
  'customer-example': {
    title: 'Real-World Customer Example',
    subtitle: 'See how VoiceSakhi simplifies everyday customer transactions in a kirana store.',
    image: customerExample,
    alt: 'Mermaid diagram showing a VoiceSakhi customer transaction example',
  },
  'voice-command-flow': {
    title: 'How VoiceSakhi Understands Your Voice',
    subtitle: "Explore how a shopkeeper's spoken command is recognized, processed and converted into an action.",
    image: voiceCommandFlow,
    alt: 'Mermaid diagram showing the VoiceSakhi voice command flow',
  },
  'system-architecture': {
    title: 'VoiceSakhi System Architecture',
    subtitle: 'Explore the technologies and components that power VoiceSakhi.',
    image: systemArchitecture,
    alt: 'Mermaid diagram showing the VoiceSakhi system architecture',
  },
};

export default function ExplorePage() {
  const { diagramId } = useParams();
  const diagram = diagrams[diagramId];
  const [zoom, setZoom] = useState(1);
  if (!diagram) return <Navigate to="/" replace />;

  return <main className="explore-page">
    <header className="explore-header">
      <Link to="/" className="explore-brand" aria-label="VoiceSakhi home"><BrandLogo /></Link>
      <ThemeToggle />
    </header>
    <section className="explore-content">
      <Link to="/" className="explore-back"><ArrowLeft size={16} /> Back to Home</Link>
      <div className="explore-heading"><span className="explore-kicker">EXPLORE VOICESAKHI</span><h1>{diagram.title}</h1><p>{diagram.subtitle}</p></div>
      <div className="diagram-card">
        <div className="diagram-toolbar" aria-label="Diagram zoom controls">
          <span>Diagram view</span>
          <div>
            <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom((value) => Math.max(0.6, Math.round((value - 0.2) * 10) / 10))}><ZoomOut size={17} /></button>
            <output aria-live="polite">{Math.round(zoom * 100)}%</output>
            <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((value) => Math.min(2, Math.round((value + 0.2) * 10) / 10))}><ZoomIn size={17} /></button>
            <button type="button" aria-label="Reset zoom" title="Reset zoom" onClick={() => setZoom(1)}><RotateCcw size={15} /></button>
          </div>
        </div>
        <div className="diagram-viewport">
          <img src={diagram.image} alt={diagram.alt} style={{ width: `${zoom * 100}%` }} />
        </div>
      </div>
    </section>
  </main>;
}
