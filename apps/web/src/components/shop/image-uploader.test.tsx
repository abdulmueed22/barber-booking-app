import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { UploadAbortedError, uploadToCloudinary } from '@/lib/cloudinary';
import { ImageUploader } from './image-uploader';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

vi.mock('@/lib/cloudinary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cloudinary')>();
  return { ...actual, uploadToCloudinary: vi.fn() };
});

const post = vi.mocked(api.post);
const upload = vi.mocked(uploadToCloudinary);

const signature = {
  cloudName: 'demo',
  apiKey: 'k',
  timestamp: 1,
  folder: 'barber-booking/shops/s/logo',
  allowedFormats: 'jpg,png,webp',
  signature: 'sig',
  maxBytes: 5 * 1024 * 1024,
};

function fileOf(type: string, size = 1000) {
  const file = new File(['x'], 'photo', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function pick(file: File) {
  const input = document.querySelector('input[type=file]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe('ImageUploader', () => {
  beforeEach(() => {
    post.mockReset();
    upload.mockReset();
  });

  const renderIt = (onUploaded = vi.fn().mockResolvedValue(undefined)) => {
    render(
      <ImageUploader
        purpose="logo"
        label="Logo"
        alt="Shop logo"
        aspect="square"
        onUploaded={onUploaded}
      />,
    );
    return onUploaded;
  };

  it('rejects 6 MB file without a request', async () => {
    renderIt();
    pick(fileOf('image/png', 6 * 1024 * 1024));
    expect(await screen.findByRole('alert')).toHaveTextContent('This image is larger than 5 MB');
    expect(post).not.toHaveBeenCalled();
  });

  it('rejects gif', async () => {
    renderIt();
    pick(fileOf('image/gif'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Use a JPG, PNG or WebP image');
    expect(post).not.toHaveBeenCalled();
  });

  it('shows progress and calls onUploaded with publicId', async () => {
    post.mockResolvedValue(signature);
    let finish: (value: { publicId: string }) => void = () => undefined;
    upload.mockImplementation((_file, _sig, options) => {
      options?.onProgress?.(40);
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const onUploaded = renderIt();
    pick(fileOf('image/jpeg'));

    expect(await screen.findByText('Uploading… 40%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(post).toHaveBeenCalledWith('/api/v1/uploads/signature', { purpose: 'logo' });

    finish({ publicId: 'barber-booking/shops/s/logo/abc' });
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith('barber-booking/shops/s/logo/abc'));
    expect(await screen.findByRole('button', { name: /Upload image/ })).toBeEnabled();
  });

  it('cancel aborts upload', async () => {
    post.mockResolvedValue(signature);
    upload.mockImplementation(
      (_file, _sig, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () =>
            reject(new UploadAbortedError('Upload cancelled')),
          );
        }),
    );
    const onUploaded = renderIt();
    pick(fileOf('image/png'));

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('button', { name: /Upload image/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onUploaded).not.toHaveBeenCalled();
  });

  it('shows not-set-up message on 503', async () => {
    post.mockRejectedValue(
      new ApiError(503, 'UPLOADS_UNAVAILABLE', 'Image uploads are not set up yet'),
    );
    renderIt();
    pick(fileOf('image/png'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Image uploads are not set up yet');
    expect(screen.getByRole('button', { name: /Upload image/ })).toBeDisabled();
  });
});
