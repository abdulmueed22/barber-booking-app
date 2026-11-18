import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PhotoGallery } from '@/components/shop/photo-gallery';

const photos = ['a', 'b', 'c'].map((id) => ({
  id,
  url: `https://res.cloudinary.com/demo/image/upload/${id}.jpg`,
}));

describe('PhotoGallery', () => {
  it('opens lightbox on thumbnail click', async () => {
    render(<PhotoGallery photos={photos} shopName="Fade Studio" />);
    await userEvent.click(screen.getByRole('button', { name: 'Open photo 2 of 3' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Fade Studio photo 2 of 3' })).toBeInTheDocument();
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('arrow keys move between photos', async () => {
    render(<PhotoGallery photos={photos} shopName="Fade Studio" />);
    await userEvent.click(screen.getByRole('button', { name: 'Open photo 3 of 3' }));
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByText('3 / 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
  });

  it('escape closes and returns focus', async () => {
    render(<PhotoGallery photos={photos} shopName="Fade Studio" />);
    const thumb = screen.getByRole('button', { name: 'Open photo 2 of 3' });
    await userEvent.click(thumb);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(thumb).toHaveFocus();
  });

  it('single photo has no previous or next', async () => {
    render(<PhotoGallery photos={photos.slice(0, 1)} shopName="Fade Studio" />);
    await userEvent.click(screen.getByRole('button', { name: 'Open photo 1 of 1' }));
    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Previous photo' })).not.toBeInTheDocument();
  });

  it('renders nothing without photos', () => {
    const { container } = render(<PhotoGallery photos={[]} shopName="Fade Studio" />);
    expect(container).toBeEmptyDOMElement();
  });
});
