import { Activity, Globe2, Sparkles, Zap } from 'lucide-react';
import { motion } from 'framer-motion';

type WelcomeScreenProps = {
  onPickPrompt: (prompt: string, enableSearch: boolean) => void;
};

const SUGGESTIONS = [
  {
    title: 'Learn something',
    subtitle: 'Explain complex topics with clarity',
    prompt: 'Explain how modern vector databases work with a concise ASCII diagram.',
    search: false,
    icon: Zap,
  },
  {
    title: 'Explore the web',
    subtitle: 'Ground answers in live Google Search',
    prompt: 'What are the most notable AI and developer tool releases this month?',
    search: true,
    icon: Globe2,
  },
  {
    title: 'Build something',
    subtitle: 'Write clean code and solve problems',
    prompt: 'Write a TypeScript helper that validates and parses CSV files with quoted fields.',
    search: false,
    icon: Activity,
  },
];

export function WelcomeScreen({ onPickPrompt }: WelcomeScreenProps) {
  return (
    <motion.section
      className="welcome"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="orb" aria-hidden="true">
        <div className="orb-core">
          <Sparkles size={30} />
        </div>
      </div>

      <div className="eyebrow">
        <span aria-hidden="true" /> YOUR INTELLIGENT WORKSPACE
      </div>

      <h1>
        What can I help
        <br />
        <em>you discover?</em>
      </h1>

      <p>
        Ask anything. Attach images. Search the live web with real citations.
        <br />
        A focused workspace to move from question to clarity.
      </p>

      <div className="suggestions">
        {SUGGESTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onPickPrompt(item.prompt, item.search)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>
                <b>{item.title}</b>
                <small>{item.subtitle}</small>
              </span>
            </button>
          );
        })}
      </div>
    </motion.section>
  );
}
