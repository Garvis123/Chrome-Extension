import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config(); // Load environment variables

console.log('🔑 Gemini API Key Status:', process.env.GEMINI_API_KEY ? '✅ Present' : '❌ Missing');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Generate autofill suggestions
const generateAutofillSuggestion = async (req, res) => {
  try {
    const { fieldName, fieldType, context, userProfile } = req.body;

    if (!fieldName || !fieldType) {
      return res.status(400).json({
        success: false,
        message: 'Field name and type are required'
      });
    }

    // Create prompt based on field type and context
    const prompt = createPrompt(fieldName, fieldType, context, userProfile);

    // Get model
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    // Generate content
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const suggestion = response.text().trim();

    res.status(200).json({
      success: true,
      data: {
        suggestion: suggestion,
        fieldName: fieldName,
        confidence: calculateConfidence(fieldType, context)
      }
    });

  } catch (error) {
    console.error('❌ AI generation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate suggestion',
      error: error.message
    });
  }
};

// Generate multiple field suggestions
const generateBulkSuggestions = async (req, res) => {
  console.log("📩 Incoming bulk-suggestions request");
  console.log("Request body:", JSON.stringify(req.body, null, 2));

  try {
    const { fields, context, userProfile } = req.body;

    if (!fields || !Array.isArray(fields)) {
      console.log("❌ Invalid fields array");
      return res.status(400).json({
        success: false,
        message: 'Fields array is required'
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      console.log("❌ Missing Gemini API Key");
      return res.status(500).json({
        success: false,
        message: 'Gemini API key not configured'
      });
    }

    const suggestions = {};
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    for (const field of fields) {
      try {
        console.log(`🔹 Generating for field: ${field.name} (${field.type})`);
        const prompt = createPrompt(field.name, field.type, context, userProfile);
        console.log("Prompt:", prompt);

        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text().trim();
        console.log(`✅ Got suggestion for ${field.name}: ${text}`);

        suggestions[field.name] = {
          value: text,
          confidence: calculateConfidence(field.type, context)
        };
      } catch (error) {
        console.error(`❌ Error generating suggestion for ${field.name}:`, error.message || error);
        suggestions[field.name] = {
          value: '',
          confidence: 0,
          error: error.message || 'Generation failed'
        };
      }
    }

    console.log("🎯 Final suggestions:", suggestions);

    // Make sure to return the data in the expected format
    res.status(200).json({
      success: true,
      data: suggestions
    });

  } catch (error) {
    console.error('🚨 Bulk AI generation error (outer try/catch):', error.message || error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate bulk suggestions',
      error: error.message || String(error)
    });
  }
};

// Create appropriate prompt based on field type
const createPrompt = (fieldName, fieldType, context = {}, userProfile = {}) => {
  const baseContext = `
User Profile: ${userProfile.name || 'Unknown'}, ${userProfile.email || ''}
Website Context: ${context.websiteUrl || ''}, ${context.formType || ''}
`;

  const fieldPrompts = {
    'text': `Generate a realistic value for the text field "${fieldName}". Consider the context and provide a single, appropriate response without explanation. ${baseContext}`,
    
    'email': `Generate a realistic email address for the field "${fieldName}". Use a format that would be appropriate for form testing. ${baseContext}`,
    
    'phone': `Generate a realistic phone number for the field "${fieldName}". Use the format appropriate for ${userProfile.preferences?.defaultCountry || 'US'}. ${baseContext}`,
    
    'address': `Generate a realistic address for the field "${fieldName}". Provide only the address line without additional formatting. ${baseContext}`,
    
    'city': `Generate a realistic city name for the field "${fieldName}". Consider the country context: ${userProfile.preferences?.defaultCountry || 'US'}. ${baseContext}`,
    
    'zipcode': `Generate a realistic postal/zip code for the field "${fieldName}". Use the format for ${userProfile.preferences?.defaultCountry || 'US'}. ${baseContext}`,
    
    'company': `Generate a realistic company name for the field "${fieldName}". Provide a professional, believable company name. ${baseContext}`,
    
    'job': `Generate a realistic job title for the field "${fieldName}". Provide a professional job title without explanation. ${baseContext}`,
    
    'date': `Generate an appropriate date for the field "${fieldName}". Use MM/DD/YYYY format. Consider if this might be a birth date, event date, etc. ${baseContext}`,
    
    'url': `Generate a realistic website URL for the field "${fieldName}". Provide a valid URL format without explanation. ${baseContext}`,
    
    'textarea': `Generate appropriate content for the textarea field "${fieldName}". Consider the context - this might be a message, comment, or description. Provide 1-2 sentences maximum. ${baseContext}`,
    
    'default': `Generate an appropriate value for the field "${fieldName}" of type "${fieldType}". Provide a realistic, contextually appropriate response. ${baseContext}`
  };

  return fieldPrompts[fieldType.toLowerCase()] || fieldPrompts['default'];
};

// Calculate confidence score based on field type and context
const calculateConfidence = (fieldType, context) => {
  const baseConfidence = {
    'text': 0.7,
    'email': 0.9,
    'phone': 0.8,
    'address': 0.6,
    'city': 0.8,
    'zipcode': 0.8,
    'company': 0.7,
    'job': 0.7,
    'date': 0.6,
    'url': 0.8,
    'textarea': 0.6
  };

  let confidence = baseConfidence[fieldType.toLowerCase()] || 0.5;

  // Adjust based on context
  if (context.websiteUrl) confidence += 0.1;
  if (context.formType) confidence += 0.1;

  return Math.min(confidence, 1.0);
};

export {
  generateAutofillSuggestion,
  generateBulkSuggestions,
  createPrompt,           
  calculateConfidence
};