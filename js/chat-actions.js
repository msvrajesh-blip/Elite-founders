```javascript
/**
 * Chat Actions and Post Submission Logic
 * Handles image attachments and publishing posts without emoji dependence.
 */

document.addEventListener('DOMContentLoaded', () => {
  const chatInput = document.getElementById('chat-input');
  const btnPostSubmit = document.getElementById('btn-post-submit');
  const btnAttachImage = document.getElementById('btn-attach-image');
  const fileInputImage = document.getElementById('file-input-image');
  const previewContainer = document.getElementById('attachment-preview-container');

  let attachedImageData = null;

  // Handle Image Attachment Click
  if (btnAttachImage && fileInputImage) {
    btnAttachImage.addEventListener('click', () => {
      fileInputImage.click();
    });

    fileInputImage.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        showStatusMessage('Please select a valid image file.', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        attachedImageData = event.target.result;
        renderImagePreview(attachedImageData, file.name);
      };
      reader.readAsDataURL(file);
    });
  }

  // Render Image Preview
  function renderImagePreview(src, filename) {
    if (!previewContainer) return;

    previewContainer.classList.remove('hidden');
    previewContainer.innerHTML = `
      <div class="relative inline-block group">
        <img src="${src}" alt="${filename}" class="h-16 w-16 object-cover rounded-lg border border-gray-700">
        <button type="button" id="btn-remove-attachment" class="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1 text-xs hover:bg-red-500 focus:outline-none" title="Remove image">
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
          </svg>
        </button>
      </div>
      <span class="text-xs text-gray-400 truncate max-w-xs">${filename}</span>
    `;

    document.getElementById('btn-remove-attachment')?.addEventListener('click', clearAttachment);
  }

  // Clear Attachment
  function clearAttachment() {
    attachedImageData = null;
    if (fileInputImage) fileInputImage.value = '';
    if (previewContainer) {
      previewContainer.innerHTML = '';
      previewContainer.classList.add('hidden');
    }
  }

  // Non-intrusive status notification helper
  function showStatusMessage(message, type = 'error') {
    let statusEl = document.getElementById('chat-status-message');
    if (!statusEl && chatInput) {
      statusEl = document.createElement('div');
      statusEl.id = 'chat-status-message';
      statusEl.className = 'text-xs mt-2 transition-all duration-200';
      chatInput.parentNode.appendChild(statusEl);
    }
    if (statusEl) {
      statusEl.textContent = message;
      statusEl.className = `text-xs mt-2 ${type === 'error' ? 'text-red-400' : 'text-green-400'}`;
      setTimeout(() => {
        statusEl.textContent = '';
      }, 3000);
    }
  }

  // Handle Post Publishing
  if (btnPostSubmit && chatInput) {
    btnPostSubmit.addEventListener('click', () => {
      const content = chatInput.value.trim();

      if (!content && !attachedImageData) {
        showStatusMessage('Please enter a message or attach an image to publish.', 'error');
        return;
      }

      const postPayload = {
        id: 'post-' + Date.now(),
        content: content,
        image: attachedImageData,
        timestamp: new Date().toISOString(),
        author: window.currentUser || { name: 'Anonymous Founder', title: 'Founder' }
      };

      // Trigger custom post creation event for render.js / founder-networks.js
      const event = new CustomEvent('newPostCreated', { detail: postPayload });
      window.dispatchEvent(event);

      // Reset form
      chatInput.value = '';
      clearAttachment();
    });
  }
});
```