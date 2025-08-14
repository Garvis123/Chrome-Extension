// Content script for form detection and autofill functionality
class AutofillManager {
  constructor() {
    this.isEnabled = true;
    this.detectedForms = new Set();
    this.fieldMappings = this.initializeFieldMappings();
    this.userData = null;
    this.apiEndpoint = 'http://localhost:3000/api';
    this.requestTimeout = 60000; // 60 seconds timeout
    
    console.log('AutofillManager initialized');
    this.initialize();
  }

  initialize() {
    this.loadUserData();
    this.observeDOM();
    this.setupMessageListener();
    this.detectExistingForms();
    
    // Make autofillManager globally available for debugging
    window.autofillManager = this;
  }

  initializeFieldMappings() {
    return {
      // Name fields
      name: ['name', 'fullname', 'full_name', 'username', 'user_name', 'fname', 'first_name', 'lname', 'last_name'],
      firstName: ['fname', 'first_name', 'firstname', 'given_name'],
      lastName: ['lname', 'last_name', 'lastname', 'family_name', 'surname'],
      
      // Email fields
      email: ['email', 'email_address', 'e_mail', 'emailaddress', 'user_email', 'login_email'],
      
      // Phone fields
      phone: ['phone', 'telephone', 'mobile', 'cell', 'phone_number', 'tel', 'contact_number'],
      
      // Address fields
      address: ['address', 'street', 'street_address', 'address_line_1', 'addr1'],
      address2: ['address2', 'address_line_2', 'addr2', 'apartment', 'suite', 'unit'],
      city: ['city', 'town', 'locality'],
      state: ['state', 'province', 'region', 'administrative_area'],
      zipcode: ['zip', 'zipcode', 'postal_code', 'postcode', 'postal'],
      country: ['country', 'country_code', 'nation'],
      
      // Other common fields
      company: ['company', 'organization', 'employer', 'business'],
      website: ['website', 'url', 'homepage', 'site'],
      job: ['job', 'title', 'position', 'occupation', 'role'],
      
      // Date fields
      birthdate: ['birthdate', 'birth_date', 'dob', 'date_of_birth'],
      
      // Generic text fields that might need AI
      message: ['message', 'comment', 'comments', 'description', 'note', 'notes', 'why', 'experience', 'hobby', 'hobbies', 'about', 'bio', 'objective'],
      reason: ['reason', 'purpose', 'why', 'explanation', 'motivation', 'goals']
    };
  }

  async loadUserData() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        const result = await chrome.storage.local.get(['userData']);
        this.userData = result.userData;
        console.log('User data loaded:', this.userData);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  }

  setupMessageListener() {
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        console.log('Content script received message:', request);
        
        switch (request.type) {
          case 'TOGGLE_AUTOFILL':
            this.isEnabled = request.enabled;
            this.highlightForms(request.enabled);
            sendResponse({ success: true });
            break;
            
          case 'TEST_AUTOFILL':
            console.log('Testing autofill with data:', request.userData);
            this.testAutofill(request.userData);
            sendResponse({ success: true });
            break;
            
          case 'FILL_FORM':
            this.fillDetectedForms();
            sendResponse({ success: true });
            break;
            
          default:
            sendResponse({ success: false, error: 'Unknown message type' });
        }
        
        return true; // Keep message channel open for async response
      });
    }
  }

  observeDOM() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            this.scanForForms(node);
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  detectExistingForms() {
    const forms = document.querySelectorAll('form');
    console.log(`Found ${forms.length} forms on page`);
    forms.forEach(form => this.analyzeForm(form));
  }

  scanForForms(element) {
    if (element.tagName === 'FORM') {
      this.analyzeForm(element);
    } else {
      const forms = element.querySelectorAll('form');
      forms.forEach(form => this.analyzeForm(form));
    }
  }

  analyzeForm(form) {
    if (this.detectedForms.has(form)) return;

    const inputs = form.querySelectorAll('input, textarea, select');
    console.log(`Analyzing form with ${inputs.length} inputs`);
    
    if (inputs.length < 1) return;

    const formData = {
      element: form,
      fields: this.categorizeFields(inputs),
      url: window.location.href
    };

    this.detectedForms.add(form);
    this.addFormIndicator(form);
    console.log('Form detected and added to set');
  }

  categorizeFields(inputs) {
    const fields = [];

    inputs.forEach(input => {
      if (input.type === 'hidden' || input.type === 'submit' || input.type === 'button') {
        return;
      }

      const fieldInfo = this.getFieldInfo(input);
      if (fieldInfo) {
        fields.push({
          element: input,
          type: fieldInfo.type,
          category: fieldInfo.category,
          confidence: fieldInfo.confidence
        });
        console.log(`Categorized field: ${input.name || input.id} as ${fieldInfo.category}`);
      }
    });

    return fields;
  }

  getFieldInfo(input) {
    const name = (input.name || '').toLowerCase();
    const id = (input.id || '').toLowerCase();
    const placeholder = (input.placeholder || '').toLowerCase();
    const label = this.getFieldLabel(input);
    const className = (input.className || '').toLowerCase();

    const searchTerms = [name, id, placeholder, label, className].join(' ');

    // Check against known field mappings
    for (const [category, patterns] of Object.entries(this.fieldMappings)) {
      for (const pattern of patterns) {
        if (searchTerms.includes(pattern)) {
          return {
            type: input.type,
            category: category,
            confidence: 0.9
          };
        }
      }
    }

    // Fallback for unrecognized fields that might need AI
    if (input.type === 'textarea' || (input.type === 'text' && searchTerms.length > 5)) {
      return {
        type: input.type,
        category: 'message', // Default to message category for AI processing
        confidence: 0.5
      };
    }

    return {
      type: input.type,
      category: 'unknown',
      confidence: 0.3
    };
  }

  getFieldLabel(input) {
    // Try to find associated label
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label.textContent.toLowerCase();
    }

    // Check for parent label
    const parentLabel = input.closest('label');
    if (parentLabel) return parentLabel.textContent.toLowerCase();

    // Look for nearby text
    const parent = input.parentElement;
    if (parent) {
      const text = parent.textContent.replace(input.value || '', '').trim().toLowerCase();
      if (text.length > 0 && text.length < 50) {
        return text;
      }
    }

    return '';
  }

  async fillForm(formData) {
    console.log('Filling form with', formData.fields.length, 'fields');
    
    const basicFields = formData.fields.filter(field => field.confidence > 0.8);
    const aiFields = formData.fields.filter(field => 
      field.confidence <= 0.8 || 
      ['message', 'reason', 'unknown'].includes(field.category)
    );

    console.log('Basic fields:', basicFields.length, 'AI fields:', aiFields.length);

    // Fill basic fields first
    this.fillBasicFields(basicFields);

    // Use AI for complex fields
    if (aiFields.length > 0) {
      await this.fillWithAI(aiFields, formData.url);
    }
  }

  fillBasicFields(fields) {
    if (!this.userData) {
      console.log('No user data available for basic fields');
      return;
    }

    console.log('Filling basic fields with user data:', this.userData);

    fields.forEach(field => {
      let value = '';

      switch (field.category) {
        case 'name':
          value = this.userData.name || '';
          break;
        case 'firstName':
          value = this.userData.name?.split(' ')[0] || '';
          break;
        case 'lastName':
          const nameParts = this.userData.name?.split(' ') || [];
          value = nameParts.slice(1).join(' ') || '';
          break;
        case 'email':
          value = this.userData.email || '';
          break;
        case 'phone':
          value = this.userData.mobile || this.userData.phone || '';
          break;
      }

      if (value && field.element) {
        console.log(`Setting ${field.category} field to: ${value}`);
        this.setFieldValue(field.element, value);
      }
    });
  }

   async fillWithAI(fields, url) {
    console.log('🤖 Using AI to fill', fields.length, 'fields');
    
    try {
      const token = await this.getStoredToken();
      if (!token) {
        console.log('No auth token available for AI requests');
        this.showMessage('Please log in to use AI autofill features', 'warning');
        return;
      }

      const fieldRequests = fields.map(field => ({
        name: field.element.name || field.element.id || 'unknown',
        type: field.type,
        placeholder: field.element.placeholder || '',
        label: this.getFieldLabel(field.element)
      }));

      console.log('🚀 Sending AI request for fields:', fieldRequests);

      const requestBody = {
        fields: fieldRequests,
        context: {
          websiteUrl: url,
          formType: this.detectFormType(fields)
        },
        userProfile: this.userData
      };

      console.log('📦 AI Request payload:', requestBody);

      const response = await this.makeBackgroundRequestWithTimeout('/ai/bulk-suggestions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(requestBody)
      });

      console.log('📬 Full AI response received:', response);
      
      // CRITICAL FIX: Better response handling
      if (response && response.success !== false) {
        let suggestions;
        
        // Handle different response structures
        if (response.data) {
          // If response has nested data
          suggestions = response.data.data || response.data.suggestions || response.data;
        } else {
          // Direct suggestions in response
          suggestions = response.suggestions || response;
        }
        
        console.log('🎯 Extracted suggestions:', suggestions);
        
        if (suggestions && typeof suggestions === 'object') {
          this.applyAISuggestions(fields, suggestions);
          this.showMessage('✅ AI autofill completed successfully!', 'success');
        } else {
          throw new Error('No valid suggestions found in response');
        }
      } else {
        throw new Error(response?.message || response?.error || 'AI request failed - no data received');
      }
    } catch (error) {
      console.error('💥 AI autofill error:', error);
      
      let errorMessage = 'AI autofill failed';
      
      if (error.message.includes('timeout') || error.message.includes('port closed')) {
        errorMessage = 'AI request timed out. The AI service may be slow or unavailable.';
      } else if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
        errorMessage = 'Cannot connect to server. Please check if backend is running on localhost:3000';
      } else if (error.message.includes('401') || error.message.includes('Unauthorized')) {
        errorMessage = 'Authentication failed. Please log in again.';
      } else if (error.message.includes('Chrome runtime error')) {
        errorMessage = 'Extension communication error. Please refresh the page and try again.';
      } else {
        errorMessage = `AI autofill failed: ${error.message}`;
      }
      
      this.showMessage(errorMessage, 'error');
    }
  }
  // Enhanced background request with timeout handling
  async makeBackgroundRequestWithTimeout(endpoint, options) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error('Request timeout - server response took too long'));
      }, this.requestTimeout);

      if (typeof chrome !== 'undefined' && chrome.runtime) {
        chrome.runtime.sendMessage({
          type: 'API_REQUEST',
          endpoint: endpoint,
          options: options
        }, (response) => {
          clearTimeout(timeoutId);
          
          if (chrome.runtime.lastError) {
            reject(new Error(`Chrome runtime error: ${chrome.runtime.lastError.message}`));
          } else if (!response) {
            reject(new Error('No response received from background script'));
          } else {
            resolve(response);
          }
        });
      } else {
        clearTimeout(timeoutId);
        reject(new Error('Chrome runtime not available'));
      }
    });
  }

  // Helper method to make requests through background script to avoid CORS
  async makeBackgroundRequestWithTimeout(endpoint, options) {
    return new Promise((resolve, reject) => {
      // Set longer timeout for AI requests
      const timeout = endpoint.includes('/ai/') ? 90000 : this.requestTimeout;
      
      const timeoutId = setTimeout(() => {
        console.error('⏰ Background request timeout');
        reject(new Error(`Request timeout after ${timeout/1000}s - server response took too long`));
      }, timeout);

      console.log('📡 Sending message to background script:', { endpoint, timeout });

      if (typeof chrome !== 'undefined' && chrome.runtime) {
        try {
          chrome.runtime.sendMessage({
            type: 'API_REQUEST',
            endpoint: endpoint,
            options: options
          }, (response) => {
            clearTimeout(timeoutId);
            
            console.log('📬 Background script response:', response);
            
            // Check for Chrome runtime errors
            if (chrome.runtime.lastError) {
              console.error('Chrome runtime error:', chrome.runtime.lastError);
              reject(new Error(`Chrome runtime error: ${chrome.runtime.lastError.message}`));
              return;
            }
            
            // Check if we got a response
            if (!response) {
              reject(new Error('No response received from background script'));
              return;
            }
            
            // Check if response indicates success
            if (response.success === false) {
              reject(new Error(response.error || 'Background request failed'));
              return;
            }
            
            resolve(response);
          });
        } catch (error) {
          clearTimeout(timeoutId);
          console.error('Error sending message:', error);
          reject(new Error(`Failed to send message to background: ${error.message}`));
        }
      } else {
        clearTimeout(timeoutId);
        reject(new Error('Chrome runtime not available'));
      }
    });
  }

 applyAISuggestions(fields, suggestions) {
    console.log('🎯 APPLYING AI SUGGESTIONS - ENHANCED');
    console.log('📋 Fields count:', fields.length);
    console.log('💡 Suggestions received:', suggestions);
    console.log('🔍 Suggestions type:', typeof suggestions);
    console.log('🔍 Suggestions structure:', {
      isObject: typeof suggestions === 'object',
      isArray: Array.isArray(suggestions),
      keys: suggestions && typeof suggestions === 'object' ? Object.keys(suggestions) : 'not object',
      hasData: !!(suggestions?.data),
      hasSuggestions: !!(suggestions?.suggestions)
    });
    
    if (!suggestions || typeof suggestions !== 'object') {
      console.error('❌ Invalid suggestions format:', suggestions);
      this.showMessage('Received invalid AI suggestions format', 'error');
      return;
    }
    
    // Handle different response formats from Gemini
    let processedSuggestions = suggestions;
    
    // If suggestions is wrapped in a data property
    if (suggestions.data && typeof suggestions.data === 'object') {
      processedSuggestions = suggestions.data;
      console.log('📦 Unwrapped suggestions from data property:', processedSuggestions);
    }
    
    // If suggestions is wrapped in a suggestions property
    if (suggestions.suggestions && typeof suggestions.suggestions === 'object') {
      processedSuggestions = suggestions.suggestions;
      console.log('📦 Unwrapped suggestions from suggestions property:', processedSuggestions);
    }
    
    let successCount = 0;
    let attemptCount = 0;
    
    fields.forEach((field, index) => {
      const fieldName = field.element.name || field.element.id || `field_${index}`;
      
      // Try multiple ways to get the suggestion
      let suggestion = processedSuggestions[fieldName] || 
                      processedSuggestions[field.element.name] || 
                      processedSuggestions[field.element.id] ||
                      processedSuggestions[`field_${index}`];
      
      console.log(`\n🔹 Processing field #${index + 1}:`, {
        fieldName,
        elementName: field.element.name,
        elementId: field.element.id,
        foundSuggestion: !!suggestion,
        suggestionValue: suggestion?.value || suggestion
      });

      // Handle both string and object suggestions
      let suggestionValue;
      if (typeof suggestion === 'string') {
        suggestionValue = suggestion.trim();
      } else if (suggestion && suggestion.value !== undefined) {
        suggestionValue = String(suggestion.value).trim();
      } else if (suggestion && typeof suggestion === 'object') {
        // Sometimes the suggestion might be an object with other properties
        suggestionValue = suggestion.text || suggestion.content || String(suggestion).trim();
      }

      if (suggestionValue && suggestionValue !== '' && suggestionValue !== 'undefined' && suggestionValue !== 'null') {
        attemptCount++;
        console.log(`✅ Attempting to set field "${fieldName}" to: "${suggestionValue}"`);
        
        const success = this.setFieldValue(field.element, suggestionValue);
        
        if (success) {
          successCount++;
          console.log(`🎉 Successfully set field: ${fieldName}`);
          this.addFieldFeedback(field.element, 'success');
        } else {
          console.warn(`❌ Failed to set field: ${fieldName}`);
          this.addFieldFeedback(field.element, 'error');
        }
      } else {
        console.log(`⏭️ Skipping field "${fieldName}":`, {
          reason: !suggestion ? 'No suggestion found' : 
                  !suggestionValue ? 'Empty/invalid suggestion value' : 'Unknown reason',
          suggestion: suggestion
        });
      }
    });

    console.log(`\n📊 FILL SUMMARY:`);
    console.log(`- Total fields: ${fields.length}`);
    console.log(`- Attempts: ${attemptCount}`);
    console.log(`- Successful: ${successCount}`);
    console.log(`- Success rate: ${attemptCount > 0 ? (successCount/attemptCount*100).toFixed(1) : 0}%`);
    
    if (successCount > 0) {
      this.showMessage(`✅ Successfully filled ${successCount}/${fields.length} fields!`, 'success');
    } else if (attemptCount > 0) {
      this.showMessage(`⚠️ Attempted to fill ${attemptCount} fields but none succeeded. Check console for details.`, 'warning');
    } else {
      this.showMessage('ℹ️ No suitable field values found in AI response.', 'info');
    }
  }

  setFieldValue(element, value) {
    if (!element || value === null || value === undefined) {
      console.warn('❌ Invalid element or value:', { element: !!element, value });
      return false;
    }

    try {
      // Convert value to string if it isn't already
      const stringValue = String(value).trim();
      
      console.log(`🔧 Setting field value:`, {
        tagName: element.tagName,
        type: element.type,
        name: element.name || 'unnamed',
        id: element.id || 'no-id',
        currentValue: element.value,
        newValue: stringValue
      });

      // Store original value for verification
      const originalValue = element.value;

      // Focus the element first
      try {
        element.focus();
      } catch (e) {
        console.debug('Could not focus element:', e.message);
      }

      // Clear existing value first
      element.value = '';

      // Handle different input types
      switch (element.type?.toLowerCase()) {
        case 'checkbox':
          const checkValue = stringValue.toLowerCase();
          element.checked = checkValue === 'true' || checkValue === '1' || checkValue === 'yes' || checkValue === 'on';
          break;
          
        case 'radio':
          if (element.value.toLowerCase() === stringValue.toLowerCase()) {
            element.checked = true;
          }
          break;
          
        case 'select-one':
        case 'select-multiple':
          // Try to find matching option by value or text
          const options = Array.from(element.options);
          let matchFound = false;
          
          for (const option of options) {
            if (option.value.toLowerCase() === stringValue.toLowerCase() ||
                option.text.toLowerCase() === stringValue.toLowerCase() ||
                option.text.toLowerCase().includes(stringValue.toLowerCase())) {
              element.value = option.value;
              matchFound = true;
              console.log(`📋 Selected option: ${option.text} (${option.value})`);
              break;
            }
          }
          
          if (!matchFound) {
            console.warn(`⚠️ No matching option found for select field. Available options:`, 
              options.map(opt => `${opt.text} (${opt.value})`));
            // Still try to set the value directly
            element.value = stringValue;
          }
          break;
          
        default:
          // For text inputs, textareas, password fields, etc.
          
          // Method 1: Direct assignment
          element.value = stringValue;
          
          // Method 2: React/Vue compatibility - set via native setter
          try {
            const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
              element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
              'value'
            )?.set;
            
            if (nativeInputValueSetter) {
              nativeInputValueSetter.call(element, stringValue);
            }
          } catch (e) {
            console.debug('Native setter not available:', e.message);
          }
          
          break;
      }

      // Trigger comprehensive events for maximum compatibility
      const events = [
        'focus',
        'input', 
        'change',
        'keydown',
        'keyup',
        'blur'
      ];

      events.forEach(eventType => {
        try {
          let event;
          
          if (eventType === 'input' || eventType === 'change') {
            event = new Event(eventType, { 
              bubbles: true, 
              cancelable: true,
              composed: true 
            });
            
            // Add inputType for input events
            if (eventType === 'input') {
              Object.defineProperty(event, 'inputType', {
                value: 'insertText',
                writable: false
              });
              Object.defineProperty(event, 'data', {
                value: stringValue,
                writable: false
              });
            }
          } else if (eventType === 'keydown' || eventType === 'keyup') {
            event = new KeyboardEvent(eventType, {
              bubbles: true,
              cancelable: true,
              key: stringValue.slice(-1) || 'a',
              code: `Key${(stringValue.slice(-1) || 'A').toUpperCase()}`,
              keyCode: stringValue.slice(-1)?.charCodeAt(0) || 65
            });
          } else {
            event = new FocusEvent(eventType, { 
              bubbles: true, 
              cancelable: true 
            });
          }
          
          element.dispatchEvent(event);
        } catch (e) {
          console.debug(`Event ${eventType} dispatch failed:`, e.message);
        }
      });

      // Additional React hooks compatibility
      try {
        // Trigger React's synthetic event system
        const reactFiberKey = Object.keys(element).find(key => 
          key.startsWith('__reactInternalInstance') || 
          key.startsWith('__reactFiber') ||
          key.startsWith('_reactInternalFiber')
        );
        
        if (reactFiberKey) {
          console.debug('🔄 React element detected, triggering additional events');
          
          // Dispatch multiple input events for React
          element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
          
          // Trigger focus/blur cycle
          setTimeout(() => {
            element.dispatchEvent(new Event('blur', { bubbles: true }));
            element.dispatchEvent(new Event('focus', { bubbles: true }));
          }, 10);
        }
      } catch (e) {
        console.debug('React compatibility check failed:', e.message);
      }

      // Verify the value was actually set
      const finalValue = element.value;
      const isSuccess = finalValue === stringValue || 
                       (finalValue !== originalValue && finalValue.length > 0);
      
      console.log(`🔍 Verification result:`, {
        original: originalValue,
        intended: stringValue,
        final: finalValue,
        success: isSuccess
      });

      if (!isSuccess && element.type !== 'checkbox' && element.type !== 'radio') {
        console.warn('⚠️ Value verification failed - trying alternative methods');
        
        // Alternative method 1: setAttribute + manual event
        try {
          element.setAttribute('value', stringValue);
          element.value = stringValue; // Double set
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (e) {
          console.warn('Alternative method 1 failed:', e.message);
        }
        
        // Alternative method 2: Character by character input simulation
        try {
          element.focus();
          element.value = '';
          
          // Simulate typing each character
          for (let i = 0; i < stringValue.length; i++) {
            const char = stringValue[i];
            element.value += char;
            
            element.dispatchEvent(new KeyboardEvent('keydown', {
              bubbles: true,
              cancelable: true,
              key: char,
              code: `Key${char.toUpperCase()}`,
              keyCode: char.charCodeAt(0)
            }));
            
            element.dispatchEvent(new Event('input', { 
              bubbles: true, 
              cancelable: true,
              composed: true
            }));
          }
          
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (e) {
          console.warn('Character simulation method failed:', e.message);
        }
      }

      // Final verification
      const postAlternativeValue = element.value;
      const finalSuccess = postAlternativeValue === stringValue || 
                          (postAlternativeValue !== originalValue && postAlternativeValue.length > 0);

      console.log(`🏁 Final verification:`, {
        finalValue: postAlternativeValue,
        success: finalSuccess
      });

      return finalSuccess;

    } catch (error) {
      console.error('💥 Critical error setting field value:', error);
      return false;
    }
  }

  addFieldFeedback(element, type = 'success') {
    if (!element || !element.parentNode) return;

    try {
      const colors = {
        success: '#d4edda',
        error: '#f8d7da', 
        warning: '#fff3cd'
      };

      const borderColors = {
        success: '#28a745',
        error: '#dc3545',
        warning: '#ffc107'
      };

      // Remove any existing feedback
      const existingFeedback = element.parentNode.querySelector('.autofill-feedback');
      if (existingFeedback) {
        existingFeedback.remove();
      }

      // Store original styles
      const originalBg = element.style.backgroundColor;
      const originalBorder = element.style.border;
      const originalTransition = element.style.transition;

      // Apply feedback styles
      element.style.transition = 'all 0.5s ease';
      element.style.backgroundColor = colors[type];
      element.style.border = `2px solid ${borderColors[type]}`;

      // Add visual indicator
      const indicator = document.createElement('div');
      indicator.className = 'autofill-feedback';
      indicator.innerHTML = type === 'success' ? '✅' : type === 'error' ? '❌' : '⚠️';
      indicator.style.cssText = `
        position: absolute;
        right: -25px;
        top: 50%;
        transform: translateY(-50%);
        background: ${borderColors[type]};
        color: white;
        padding: 2px 6px;
        border-radius: 3px;
        font-size: 10px;
        font-weight: bold;
        z-index: 10000;
        pointer-events: none;
        animation: fadeInOut 3s ease-in-out;
      `;

      // Add animation styles if not present
      if (!document.querySelector('#autofill-feedback-styles')) {
        const style = document.createElement('style');
        style.id = 'autofill-feedback-styles';
        style.textContent = `
          @keyframes fadeInOut {
            0% { opacity: 0; transform: translateY(-50%) scale(0.8); }
            20% { opacity: 1; transform: translateY(-50%) scale(1); }
            80% { opacity: 1; transform: translateY(-50%) scale(1); }
            100% { opacity: 0; transform: translateY(-50%) scale(0.8); }
          }
        `;
        document.head.appendChild(style);
      }

      // Make parent positioned if needed
      const parentPosition = getComputedStyle(element.parentNode).position;
      if (parentPosition === 'static') {
        element.parentNode.style.position = 'relative';
      }

      element.parentNode.appendChild(indicator);

      // Reset styles after feedback period
      setTimeout(() => {
        try {
          element.style.backgroundColor = originalBg;
          element.style.border = originalBorder;
          element.style.transition = originalTransition;
          
          if (indicator.parentNode) {
            indicator.remove();
          }
        } catch (e) {
          console.debug('Cleanup failed:', e.message);
        }
      }, 3000);

    } catch (error) {
      console.warn('Failed to add field feedback:', error.message);
    }
  }

  addFormIndicator(form) {
    if (form.querySelector('.autofill-indicator')) return;

    const indicator = document.createElement('div');
    indicator.className = 'autofill-indicator';
    indicator.innerHTML = `
      <div style="
        position: absolute;
        top: -10px;
        right: -10px;
        background: #10b981;
        color: white;
        padding: 2px 6px;
        border-radius: 10px;
        font-size: 10px;
        font-weight: bold;
        z-index: 10000;
        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
      ">
        ✓ Smart Fill Ready
      </div>
    `;

    form.style.position = 'relative';
    form.appendChild(indicator);

    // Auto-hide after 5 seconds
    setTimeout(() => {
      if (indicator.parentNode) {
        indicator.remove();
      }
    }, 5000);
  }

  detectFormType(fields) {
    const fieldNames = fields.map(f => f.element.name || f.element.id || '').join(' ').toLowerCase();
    
    if (fieldNames.includes('login') || fieldNames.includes('signin')) return 'login';
    if (fieldNames.includes('register') || fieldNames.includes('signup')) return 'registration';
    if (fieldNames.includes('contact') || fieldNames.includes('message')) return 'contact';
    if (fieldNames.includes('checkout') || fieldNames.includes('billing')) return 'checkout';
    if (fieldNames.includes('job') || fieldNames.includes('application')) return 'job_application';
    
    return 'general';
  }

  async getStoredToken() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        const result = await chrome.storage.local.get(['authToken']);
        return result.authToken;
      }
    } catch (error) {
      console.error('Error getting stored token:', error);
    }
    return null;
  }

  highlightForms(enabled) {
    this.detectedForms.forEach(form => {
      if (enabled) {
        form.style.outline = '2px solid #10b981';
        form.style.outlineOffset = '2px';
      } else {
        form.style.outline = '';
        form.style.outlineOffset = '';
      }
    });
  }

  testAutofill(userData) {
    console.log('🧪 TEST AUTOFILL CALLED with:', userData);
    this.userData = userData;
    
    // Find forms and fill them
    const forms = document.querySelectorAll('form');
    console.log(`Found ${forms.length} forms for testing`);
    
    if (forms.length > 0) {
      forms.forEach((form, index) => {
        console.log(`🔍 Processing test form ${index + 1}`);
        
        // Add form to detected forms if not already there
        if (!this.detectedForms.has(form)) {
          this.analyzeForm(form);
        }
        
        const inputs = form.querySelectorAll('input, textarea, select');
        console.log(`Form ${index + 1} has ${inputs.length} input elements`);
        
        const formData = {
          element: form,
          fields: this.categorizeFields(inputs),
          url: window.location.href
        };
        
        console.log(`Form ${index + 1} categorized fields:`, formData.fields);
        
        this.fillForm(formData);
      });
      
      this.showMessage('Autofill test initiated! Check console and forms.', 'info');
    } else {
      this.showMessage('No forms found on this page to test autofill.', 'warning');
    }
  }

  showMessage(message, type = 'info') {
    const toast = document.createElement('div');
    const colors = {
      success: '#10b981',
      error: '#ef4444',
      warning: '#f59e0b',
      info: '#3b82f6'
    };
    
    toast.innerHTML = `
      <div style="
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${colors[type]};
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        z-index: 10001;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        max-width: 300px;
        animation: slideIn 0.3s ease-out;
      ">
        ${message}
      </div>
    `;

    // Add animation keyframes if not already present
    if (!document.querySelector('#autofill-animations')) {
      const style = document.createElement('style');
      style.id = 'autofill-animations';
      style.textContent = `
        @keyframes slideIn {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `;
      document.head.appendChild(style);
    }

    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.remove();
      }
    }, 4000);
  }

  fillDetectedForms() {
    console.log('🎯 Filling all detected forms');
    console.log('📋 Detected forms count:', this.detectedForms.size);
    
    if (this.detectedForms.size === 0) {
      this.showMessage('No forms detected on this page', 'warning');
      return;
    }

    let totalFormsProcessed = 0;
    
    this.detectedForms.forEach((form, index) => {
      try {
        console.log(`📝 Processing form ${index + 1}`);
        
        const inputs = form.querySelectorAll('input, textarea, select');
        const formData = {
          element: form,
          fields: this.categorizeFields(inputs),
          url: window.location.href
        };
        
        console.log(`Form ${index + 1} has ${formData.fields.length} fields`);
        
        if (formData.fields.length > 0) {
          this.fillForm(formData);
          totalFormsProcessed++;
        }
      } catch (error) {
        console.error(`Error processing form ${index + 1}:`, error);
      }
    });
    
    if (totalFormsProcessed > 0) {
      this.showMessage(`Processing ${totalFormsProcessed} forms...`, 'info');
    }
  }

  // Test connection to backend via background script
  async testBackendConnection() {
    try {
      console.log('Testing backend connection...');
      const response = await this.makeBackgroundRequest('/test', { method: 'GET' });
      
      if (response.success !== false) {
        console.log('Backend connection successful:', response);
        this.showMessage('Backend connection successful!', 'success');
        return true;
      } else {
        console.error('Backend connection failed:', response);
        this.showMessage('Backend connection failed', 'error');
        return false;
      }
    } catch (error) {
      console.error('Backend connection error:', error);
      this.showMessage('Cannot connect to backend server', 'error');
      return false;
    }
  }
}

// Initialize the autofill manager when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.autofillManager = new AutofillManager();
  });
} else {
  window.autofillManager = new AutofillManager();
}

// Enhanced debug functions for testing
window.testAIFilling = async function() {
  console.log('🧪 TESTING AI FILLING WITH DETAILED LOGGING');
  
  if (!window.autofillManager) {
    console.error('❌ AutofillManager not found!');
    return;
  }

  // Set test user data
  window.autofillManager.userData = {
    name: 'Parv Modi',
    email: 'parvmodi11@gmail.com',
    mobile: '+91-9876543210'
  };

  // Find forms
  const forms = document.querySelectorAll('form');
  console.log(`📋 Found ${forms.length} forms on page`);

  if (forms.length === 0) {
    console.warn('⚠️ No forms found on this page');
    return;
  }

  // Process first form
  const form = forms[0];
  const inputs = form.querySelectorAll('input, textarea, select');
  console.log(`📝 Form has ${inputs.length} input elements`);

  // Log all inputs for debugging
  inputs.forEach((input, i) => {
    console.log(`Input ${i + 1}:`, {
      name: input.name,
      id: input.id,
      type: input.type,
      tagName: input.tagName,
      placeholder: input.placeholder,
      value: input.value
    });
  });

  // Categorize fields
  const fields = window.autofillManager.categorizeFields(inputs);
  console.log('🏷️ Categorized fields:', fields);

  // Test AI filling
  try {
    await window.autofillManager.fillWithAI(fields, window.location.href);
    console.log('✅ AI filling completed');
  } catch (error) {
    console.error('❌ AI filling failed:', error);
  }
};

// Test individual field filling
window.testFieldFilling = function() {
  console.log('🔧 TESTING INDIVIDUAL FIELD FILLING');
  
  const inputs = document.querySelectorAll('input[type="text"], textarea');
  console.log(`Found ${inputs.length} text inputs to test`);
  
  inputs.forEach((input, i) => {
    if (i < 5) { // Test first 5 inputs only
      const testValue = `Test Value ${i + 1}`;
      console.log(`Testing input ${i + 1}: ${input.name || input.id || 'unnamed'}`);
      
      const success = window.autofillManager.setFieldValue(input, testValue);
      console.log(`Result: ${success ? '✅ Success' : '❌ Failed'} - Final value: "${input.value}"`);
    }
  });
};

// Check what suggestions we're getting
window.testManualSuggestions = function() {
  console.log('🧪 Testing with manual suggestions');
  
  if (!window.autofillManager) {
    console.error('❌ AutofillManager not found!');
    return;
  }

  const forms = document.querySelectorAll('form');
  if (forms.length === 0) {
    console.error('❌ No forms found');
    return;
  }

  const form = forms[0];
  const inputs = form.querySelectorAll('input, textarea, select');
  const fields = window.autofillManager.categorizeFields(inputs);
  
  // Create test suggestions in multiple formats
  const testSuggestions = {};
  fields.forEach((field, index) => {
    const fieldName = field.element.name || field.element.id || `field_${index}`;
    testSuggestions[fieldName] = `Test Value ${index + 1}`;
  });
  
  console.log('🎯 Test suggestions:', testSuggestions);
  window.autofillManager.applyAISuggestions(fields, testSuggestions);
};

console.log('🛠️ Enhanced autofill manager loaded with fixes for Chrome runtime errors');
console.log('💡 Run testManualSuggestions() to test without backend');