import logging
import smtplib
from email.message import EmailMessage

from .config import get_settings


logger = logging.getLogger("furniturebom.mail")


def send_email(recipient: str, subject: str, body: str) -> None:
    settings = get_settings()
    message = EmailMessage()
    message["From"] = settings.email_from
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)

    smtp_host = settings.smtp_host
    smtp_username = settings.smtp_username
    smtp_password = settings.smtp_password
    if not smtp_host or not smtp_username or smtp_password is None:
        if settings.is_production:
            raise RuntimeError("Email service is not configured.")
        logger.info("Development email for %s:\n%s", recipient, body)
        return

    with smtplib.SMTP(smtp_host, settings.smtp_port, timeout=15) as server:
        server.starttls()
        server.login(smtp_username, smtp_password.get_secret_value())
        server.send_message(message)
