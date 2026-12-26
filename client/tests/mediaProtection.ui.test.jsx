import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useMediaProtection } from '../src/hooks/useMediaProtection.js';

afterEach(() => cleanup());

function MediaTestHarness() {
  useMediaProtection();

  return (
    <div>
      <img src="https://ik.imagekit.io/demo/betta.jpg" alt="Betta fish" />
      <video data-testid="promo-video" />
      <p>Normal description text</p>
      <input aria-label="Search" />
    </div>
  );
}

describe('useMediaProtection', () => {
  it('blocks right-click contextmenu and dragstart on images and videos', () => {
    render(<MediaTestHarness />);

    const img = screen.getByAltText('Betta fish');
    const video = screen.getByTestId('promo-video');

    const imgContext = createEvent.contextMenu(img);
    fireEvent(img, imgContext);
    expect(imgContext.defaultPrevented).toBe(true);

    const imgDrag = createEvent.dragStart(img);
    fireEvent(img, imgDrag);
    expect(imgDrag.defaultPrevented).toBe(true);

    const videoContext = createEvent.contextMenu(video);
    fireEvent(video, videoContext);
    expect(videoContext.defaultPrevented).toBe(true);

    const videoDrag = createEvent.dragStart(video);
    fireEvent(video, videoDrag);
    expect(videoDrag.defaultPrevented).toBe(true);
  });

  it('keeps right-click working normally on text and form inputs', () => {
    render(<MediaTestHarness />);

    const text = screen.getByText('Normal description text');
    const input = screen.getByLabelText('Search');

    const textContext = createEvent.contextMenu(text);
    fireEvent(text, textContext);
    expect(textContext.defaultPrevented).toBe(false);

    const inputContext = createEvent.contextMenu(input);
    fireEvent(input, inputContext);
    expect(inputContext.defaultPrevented).toBe(false);
  });
});
