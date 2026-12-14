-- "El 8 de la semana": aviso a cada nominado cuando se abre la votación.
ALTER TABLE social_notifications MODIFY type ENUM(
  'friend_request','friend_accepted','match_invitation','group_invitation',
  'match_cancelled','match_updated','easypass_gift',
  'post_match_summary','unclaimed_tickets','easypoints_reward',
  'slot_alert','reactivation','idle_balance','friend_joined','profile_reaction',
  'match_video','friend_league','weekly_award','weekly_card','weekly_lineup_nominee'
) NOT NULL;
