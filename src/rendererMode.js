// Shared renderer backend switch: opt-in via ?renderer=webgpu while WebGL2 remains the default
export const IS_WEBGPU = typeof location !== 'undefined' && new URLSearchParams(location.search).get('renderer') === 'webgpu';
