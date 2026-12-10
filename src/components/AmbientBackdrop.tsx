import React from 'react';

interface AmbientBackdropProps {
  dimmed?: boolean;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({ dimmed }) => {
  return (
    <div className={`ambient-backdrop${dimmed ? ' is-dimmed' : ''}`} aria-hidden="true">
      <div className="ambient-orb ambient-orb-1" />
      <div className="ambient-orb ambient-orb-2" />
      <div className="ambient-orb ambient-orb-3" />
    </div>
  );
};
