const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');
require('dotenv').config();

const app = express();
const PORT = 3000;

// Configure multer for handling audio uploads
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB limit
    }
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));


// API FUNCTIONS

// 1. Speech to Text (Whisper)
async function getTranscription(audioBuffer) {
    const formData = new FormData();
    formData.append('file', audioBuffer, {
        filename: 'audio.webm',
        contentType: 'audio/webm'
    });
    formData.append('model', 'whisper-1');
    formData.append('language', 'el');

    const response = await axios.post(
        'https://api.openai.com/v1/audio/transcriptions',
        formData,
        {
            headers: {
                'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
                ...formData.getHeaders()
            }
        }
    );

    return response.data.text;
}

// 2. ChatGPT Response - Βελτιωμένο για καλύτερη προφορά GPT-4o
async function getChatGPTResponse(text) {
    const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
            model: 'gpt-4o',
            messages: [
                {
                    role: 'system',
                    content: 'Είσαι ένας εξυπηρετικός βοηθός που απαντά στα ελληνικά με σύντομες και περιεκτικές απαντήσεις. Χρησιμοποίησε απλές, κοινές λέξεις και αποφυγε σύνθετους όρους. Γράψε με φυσικό τρόπο όπως θα μιλούσες, όχι όπως θα έγραφες. Χρησιμοποίησε κόμματα για φυσικές παύσεις.'
                },
                {
                    role: 'user',
                    content: text
                }
            ],
            max_tokens: 150,
            temperature: 0.7
        },
        {
            headers: {
                'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
                'Content-Type': 'application/json'
            }
        }
    );

    return response.data.choices[0].message.content;
}

// 3. Text to Speech - Βελτιωμένο με HD και παύσεις
async function getTextToSpeech(text) {
    // Προσθήκη παύσεων για καλύτερη προφορά
    let improvedText = text
        .replace(/\. /g, '... ')      // Περισσότερη παύση μετά από τελείες
        .replace(/\, /g, ', ')        // Διατήρηση κομμάτων
        .replace(/\;/g, ',')          // Αντικατάσταση ; με ,
        .trim();

    const response = await axios.post(
        'https://api.openai.com/v1/audio/speech',
        {
            model: 'tts-1-hd',      // HD ποιότητα - καλύτερη προφορά!
            voice: 'alloy',         // Πιο σταθερή φωνή
            input: improvedText,
            response_format: 'mp3',
            speed: 1.0              // Λίγο πιο αργά για σαφήνεια
        },
        {
            headers: {
                'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
                'Content-Type': 'application/json'
            },
            responseType: 'arraybuffer'
        }
    );

    return Buffer.from(response.data);
}


// MAIN ENDPOINT - Επεξεργασία φωνής

app.post('/processVoice', upload.single('audio'), async (req, res) => {
    try {
        const audioBuffer = req.file.buffer;
        const username = req.body.username || 'Χρήστης';

        console.log(`[${new Date().toLocaleTimeString()}] Νέα ερώτηση από: ${username}`);

        // 1. Speech to Text
        console.log('  → Μετατροπή φωνής σε κείμενο...');
        const transcription = await getTranscription(audioBuffer);
        console.log(`  → Ερώτηση: "${transcription}"`);

        // 2. ChatGPT Response
        console.log('  → Λήψη απάντησης από ChatGPT...');
        const responseText = await getChatGPTResponse(transcription);
        console.log(`  → Απάντηση: "${responseText}"`);

        // 3. Text to Speech
        console.log('  → Μετατροπή κειμένου σε φωνή (HD)...');
        const ttsAudioBuffer = await getTextToSpeech(responseText);

        // 4. Αποστολή audio πίσω στον browser
        res.json({
            success: true,
            transcription: transcription,
            response: responseText,
            audio: ttsAudioBuffer.toString('base64'), // Base64 για το frontend
            username: username
        });

        console.log(`  ✅ Ολοκληρώθηκε για: ${username}\n`);

    } catch (error) {
        console.error('❌ Σφάλμα:', error.message);
        res.status(500).json({ 
            success: false,
            error: error.message 
        });
    }
});


// HEALTH CHECK


app.get('/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        service: 'Standalone Voice Assistant - Improved TTS',
        timestamp: new Date().toISOString()
    });
});


// START SERVER


app.listen(PORT, () => {
    
    console.log('🎙️ Voice Assistant Server - IMPROVED');
    console.log(`║   Server running: http://localhost:${PORT}    ║`);
    console.log('💡 Βελτιώσεις:');
    console.log('   ✅ TTS-1-HD model για καλύτερη ποιότητα');
    console.log('   ✅ Alloy voice - πιο σταθερή για ελληνικά');
    console.log('   ✅ Speed 1.0x για σαφήνεια');
    console.log('   ✅ Βελτιωμένες παύσεις στο κείμενο');
    console.log('   ✅ Φυσικότερο ChatGPT prompt\n');
});