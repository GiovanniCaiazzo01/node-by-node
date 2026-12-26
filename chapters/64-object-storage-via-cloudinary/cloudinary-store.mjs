import { pipeline } from 'node:stream/promises';

// Inject cloudinary.v2.uploader. The SDK and credentials are optional for offline lessons.
export function createCloudinaryStore(uploader) {
  if (typeof uploader?.upload_stream !== 'function' || typeof uploader?.destroy !== 'function') {
    throw new TypeError('A Cloudinary v2 uploader is required');
  }
  return {
    async upload({ source, publicId }) {
      if (!source || typeof source.pipe !== 'function' || typeof publicId !== 'string') {
        throw new TypeError('Readable source and allocated public ID required');
      }
      let callback;
      const response = new Promise((resolve, reject) => {
        callback = (error, result) => error ? reject(error) : resolve(result);
      });
      // The SDK callback can reject before pipeline settles; avoid an unhandled rejection.
      response.catch(() => {});
      let destination;
      try {
        destination = uploader.upload_stream({
          public_id: publicId, resource_type: 'image', type: 'authenticated',
          overwrite: false, use_filename: false, unique_filename: false,
        }, callback);
      } catch (error) {
        // No pipeline was started, so release the staged source here.
        source.destroy?.();
        throw error;
      }
      // A provider can report an error before its Writable finishes. Waiting for
      // pipeline() first would leave this request pending if that stream stalls.
      // Destroying the destination tells pipeline() to release both streams.
      const transfer = pipeline(source, destination);
      const providerResult = response.catch((error) => {
        destination.destroy(error);
        throw error;
      });
      const [, result] = await Promise.all([transfer, providerResult]);
      return {
        publicId: result?.public_id, assetId: result?.asset_id,
        bytes: result?.bytes, resourceType: result?.resource_type,
        deliveryType: result?.type,
      };
    },
    async remove({ publicId }) {
      const response = await uploader.destroy(publicId, {
        resource_type: 'image', type: 'authenticated', invalidate: true,
      });
      if (response?.result !== 'ok' && response?.result !== 'not found') {
        throw new Error('Cloudinary deletion was not confirmed');
      }
    },
  };
}
