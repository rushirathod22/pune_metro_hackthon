from fastapi import APIRouter

from app.schemas.transit import AssistantChatRequest, AssistantChatResponse
from app.services.gemini_service import GeminiService, GeminiUnavailableError

router = APIRouter(prefix="/assistant", tags=["Multilingual Companion"])


@router.post("/chat", response_model=AssistantChatResponse)
def chat_with_assistant(request: AssistantChatRequest) -> AssistantChatResponse:
    gemini = GeminiService()
    if not gemini.is_configured:
        fallback_replies = {
            "English": "MetroMind AI assistant is in offline demo mode (no Gemini API key configured). You can still explore journey planning fallbacks, simulated crowd insights, and simulated ride pooling.",
            "Hindi": "MetroMind AI सहायक अभी ऑफ़लाइन डेमो मोड में है (Gemini API कुंजी कॉन्फ़िगर नहीं है)। आप फिर भी यात्रा फ़ॉलबैक, सिम्युलेटेड भीड़ और राइड पूलिंग देख सकते हैं।",
            "Marathi": "MetroMind AI सहाय्यक सध्या ऑफलाइन डेमो मोडमध्ये आहे (Gemini API की कॉन्फिगर केलेली नाही). तुम्ही तरीही प्रवास फॉलबॅक, सिम्युलेटेड गर्दी आणि राइड पूलिंग पाहू शकता.",
        }
        return AssistantChatResponse(
            reply=fallback_replies[request.language],
            language=request.language,
            ai_powered=False,
        )

    prompt = (
        f"Respond to the commuter's question in {request.language}.\n"
        f"Context: {request.context or 'None provided'}\n"
        f"Question: {request.message}\n"
        "Keep the answer concise, practical, and honest about any unverified or simulated data."
    )
    try:
        reply = gemini.generate_text(prompt)
        return AssistantChatResponse(
            reply=reply,
            language=request.language,
            ai_powered=True,
        )
    except GeminiUnavailableError:
        return AssistantChatResponse(
            reply="We couldn't reach the AI assistant right now. Please try again shortly.",
            language=request.language,
            ai_powered=False,
        )
