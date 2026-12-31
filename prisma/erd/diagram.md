```mermaid
erDiagram

        UserRole {
            manager manager
backoffice backoffice
operator operator
        }
    


        UserFunction {
            SDR SDR
CLOSER CLOSER
        }
    


        password_reset_flow_status {
            requested requested
link_generated link_generated
email_sent email_sent
verification_pending verification_pending
token_verified token_verified
completed completed
expired expired
invalidated invalidated
failed failed
        }
    


        password_reset_event_type {
            requested requested
link_generated link_generated
email_sent email_sent
email_failed email_failed
email_delivered email_delivered
email_opened email_opened
email_clicked email_clicked
page_opened page_opened
verification_started verification_started
token_verified token_verified
token_rejected token_rejected
password_updated password_updated
password_update_failed password_update_failed
expired expired
invalidated invalidated
failed failed
        }
    


        MeetingHeald {
            yes yes
no no
        }
    


        BethaniaOutboxStatus {
            pending pending
sending sending
sent sent
failed failed
suppressed suppressed
        }
    


        TeamMeetingSlotReservationSource {
            internal internal
public_form public_form
        }
    


        TeamMeetingSlotReservationState {
            reserved reserved
consumed consumed
released released
        }
    


        LeadStatus {
            new_opportunity new_opportunity
scheduled scheduled
no_show no_show
pricingRequest pricingRequest
future_sale future_sale
offerNegotiation offerNegotiation
pending_documents pending_documents
offerSubmission offerSubmission
dps_agreement dps_agreement
invoicePayment invoicePayment
disqualified disqualified
opportunityLost opportunityLost
operator_denied operator_denied
contract_finalized contract_finalized
        }
    


        LeadProposalReviewStatus {
            pending pending
submitted submitted
criticized criticized
approved approved
        }
    


        LeadRequiredDocumentType {
            rg rg
address_proof address_proof
social_contract social_contract
        }
    


        LeadRequiredDocumentStatus {
            pending pending
uploaded uploaded
approved approved
rejected rejected
        }
    


        LeadOriginChannel {
            manual manual
csv_import csv_import
public_form public_form
legacy_public_widget legacy_public_widget
studio_webhook studio_webhook
meta_webhook meta_webhook
whatsapp_manual whatsapp_manual
email_campaign email_campaign
        }
    


        backoffice_lead_status {
            new_opportunity new_opportunity
scheduled scheduled
no_show no_show
new_adhesion new_adhesion
lost lost
implementation implementation
finalized finalized
proposal proposal
future_contact future_contact
deal_closed deal_closed
disqualified disqualified
        }
    


        backoffice_adhesion_status {
            pending pending
paid paid
overdue overdue
expired expired
canceled canceled
        }
    


        backoffice_adhesion_plan {
            crm crm
        }
    


        backoffice_adhesion_billing_cycle {
            monthly monthly
quarterly quarterly
quadrimester quadrimester
semiannual semiannual
annual annual
        }
    


        backoffice_lead_origin {
            manual manual
webhook_meta webhook_meta
landing_page landing_page
public_form public_form
        }
    


        backoffice_webhook_source {
            meta meta
        }
    


        backoffice_webhook_event_status {
            received received
processed processed
failed failed
        }
    


        asaas_webhook_event_status {
            pending pending
processing processing
processed processed
failed failed
        }
    


        payment_provider_event_inbox_status {
            pending pending
processing processing
processed processed
failed failed
tombstoned tombstoned
        }
    


        payment_provider_event_outbox_status {
            pending pending
processing processing
delivered delivered
failed failed
dead_letter dead_letter
        }
    


        payment_provider_key {
            ASAAS ASAAS
ABACATE_PAY ABACATE_PAY
        }
    


        payment_provider_environment {
            DEV DEV
PRODUCTION PRODUCTION
        }
    


        payment_provider_rollout_state {
            DISABLED DISABLED
SANDBOX_VALIDATED SANDBOX_VALIDATED
APPROVED APPROVED
ACTIVE ACTIVE
        }
    


        payment_provider_health_status {
            UNKNOWN UNKNOWN
HEALTHY HEALTHY
UNHEALTHY UNHEALTHY
        }
    


        payment_provider_route {
            NEW_ROUTER NEW_ROUTER
LEGACY_ASAAS LEGACY_ASAAS
        }
    


        payment_provider_identity_type {
            CUSTOMER CUSTOMER
PAYMENT PAYMENT
SUBSCRIPTION SUBSCRIPTION
CHECKOUT CHECKOUT
SESSION SESSION
        }
    


        payment_provider_migration_gate_status {
            PENDING PENDING
ACTIVE ACTIVE
REVOKED REVOKED
EXPIRED EXPIRED
        }
    


        payment_provider_session_status {
            OPEN OPEN
COMPLETED COMPLETED
FAILED FAILED
EXPIRED EXPIRED
CANCELED CANCELED
        }
    


        payment_provider_attempt_status {
            CREATED CREATED
PENDING PENDING
CONFIRMED CONFIRMED
FAILED FAILED
REFUNDED REFUNDED
DISPUTED DISPUTED
EXPIRED EXPIRED
CANCELED CANCELED
UNKNOWN UNKNOWN
        }
    


        asaas_account {
            primary primary
legacy legacy
        }
    


        asaas_account_migration_status {
            pending pending
customer_created customer_created
awaiting_due_date awaiting_due_date
subscription_created subscription_created
legacy_removed legacy_removed
paused_awaiting_card paused_awaiting_card
initial_payment_confirmed initial_payment_confirmed
legacy_deactivated legacy_deactivated
done done
requires_card_reauth requires_card_reauth
failed failed
        }
    


        asaas_card_reauthorization_attempt_status {
            processing processing
confirmed confirmed
declined declined
unknown unknown
        }
    


        backoffice_webhook_token_status {
            active active
replaced replaced
expired expired
        }
    


        backoffice_webhook_token_expiry_mode {
            hours_24 hours_24
months_6 months_6
indeterminate indeterminate
        }
    


        backoffice_cron_status {
            running running
success success
failed failed
        }
    


        filter_preset_scope {
            crm crm
performance performance
board board
carteira carteira
        }
    


        filter_preset_visibility {
            private private
team team
        }
    


        TeamStatusRuleType {
            disabled_status disabled_status
lead_time lead_time
combined_transition combined_transition
        }
    


        BackofficeLeadTransitionFieldKey {
            age age
currentHealthPlan currentHealthPlan
referenceHospital referenceHospital
currentTreatment currentTreatment
email email
phone phone
cnpj cnpj
        }
    


        BackofficeLeadTransitionGateType {
            allowed_target_statuses allowed_target_statuses
block_targets_when_field_equals block_targets_when_field_equals
require_meeting_heald_on_exit require_meeting_heald_on_exit
require_no_show_preconditions require_no_show_preconditions
require_sales_info require_sales_info
require_finalize_contract require_finalize_contract
require_schedule_artifacts require_schedule_artifacts
require_trigger_future_sale require_trigger_future_sale
require_trigger_loss_reason require_trigger_loss_reason
require_email_for_online_schedule require_email_for_online_schedule
require_finalize_contract_flow require_finalize_contract_flow
require_closer require_closer
        }
    


        TeamLeadTimeUnit {
            hours hours
days days
        }
    


        ActivityType {
            note note
call call
whatsapp whatsapp
email email
status_change status_change
task task
studio_bot studio_bot
meeting meeting
visit visit
missed missed
        }
    


        task_type {
            call call
documentation documentation
email email
proposal proposal
whatsapp whatsapp
meeting meeting
other other
        }
    


        task_assignee_status {
            PENDING PENDING
IN_PROGRESS IN_PROGRESS
DONE DONE
CANCELED CANCELED
OVERDUE OVERDUE
        }
    


        InviteDispatchStatus {
            sent_google sent_google
sent_resend sent_resend
failed failed
        }
    


        BackofficeInviteDispatchStatus {
            sent_google sent_google
sent_resend sent_resend
failed failed
        }
    


        backoffice_email_dispatch_provider {
            resend resend
google_calendar google_calendar
        }
    


        backoffice_email_recipient_kind {
            account account
google google
external external
        }
    


        backoffice_email_dispatch_category {
            access_invite access_invite
access_reset access_reset
invoice_notification invoice_notification
adhesion_invite adhesion_invite
schedule_invite schedule_invite
welcome welcome
operator_invite operator_invite
meeting_invite meeting_invite
subscription_notification subscription_notification
delinquency_reminder delinquency_reminder
adhesion_notification adhesion_notification
account_deletion account_deletion
lead_notification lead_notification
other other
        }
    


        backoffice_email_dispatch_status {
            queued queued
sent sent
delivered delivered
opened opened
clicked clicked
bounced bounced
complained complained
failed failed
delivery_delayed delivery_delayed
suppressed suppressed
        }
    


        backoffice_email_dispatch_event_type {
            sent sent
delivered delivered
opened opened
clicked clicked
bounced bounced
complained complained
delivery_delayed delivery_delayed
unsubscribed unsubscribed
suppressed suppressed
failed failed
        }
    


        backoffice_email_campaign_status {
            draft draft
scheduled scheduled
sending sending
sent sent
canceled canceled
failed failed
        }
    


        backoffice_email_campaign_type {
            live_weekly live_weekly
        }
    


        backoffice_email_campaign_dispatch_status {
            sending sending
completed completed
failed failed
        }
    


        backoffice_email_log_status {
            queued queued
sent sent
delivered delivered
opened opened
clicked clicked
bounced bounced
complained complained
failed failed
        }
    


        backoffice_email_event_type {
            sent sent
delivered delivered
opened opened
clicked clicked
bounced bounced
complained complained
delivery_delayed delivery_delayed
unsubscribed unsubscribed
failed failed
        }
    


        backoffice_email_orphan_event_status {
            pending pending
processed processed
failed failed
skipped skipped
        }
    


        backoffice_email_import_job_status {
            pending pending
processing processing
completed completed
failed failed
        }
    


        backoffice_email_import_source_format {
            csv csv
json json
        }
    


        backoffice_product_type {
            PLAN PLAN
ADDON ADDON
        }
    


        backoffice_product_billing_mode {
            RECURRING RECURRING
LIFETIME LIFETIME
        }
    


        installment_split_mode {
            EQUAL EQUAL
CUSTOM CUSTOM
        }
    


        backoffice_payment_method {
            PIX PIX
CREDIT_CARD CREDIT_CARD
        }
    


        backoffice_subscription_status {
            active active
suspended suspended
canceled canceled
expired expired
        }
    


        backoffice_feature_access_mode {
            PUBLIC PUBLIC
PAID PAID
ADDON ADDON
        }
    


        backoffice_feature_access_level {
            NONE NONE
READ READ
FULL FULL
        }
    


        backoffice_feature_grant_type {
            BETA BETA
        }
    


        backoffice_ban_status {
            ACTIVE ACTIVE
LIFTED LIFTED
        }
    


        backoffice_ban_scope {
            INDIVIDUAL INDIVIDUAL
ACCOUNT ACCOUNT
        }
    


        backoffice_beta_team_scope {
            ALL_TEAMS ALL_TEAMS
SPECIFIC_TEAMS SPECIFIC_TEAMS
        }
    


        backoffice_access_principal {
            MASTER MASTER
MANAGER MANAGER
BACKOFFICE BACKOFFICE
OPERATOR OPERATOR
SDR SDR
CLOSER CLOSER
CAN_MANAGE_TEAMS CAN_MANAGE_TEAMS
CAN_CREATE_USERS CAN_CREATE_USERS
        }
    


        backoffice_deletion_entity_type {
            LEAD LEAD
TEAM TEAM
PROFILE PROFILE
TEAM_MEMBERSHIP TEAM_MEMBERSHIP
        }
    


        backoffice_deletion_request_type {
            USER_DELETE USER_DELETE
TEAM_DELETE TEAM_DELETE
        }
    


        backoffice_deletion_request_status {
            pending pending
approved approved
rejected rejected
cancelled cancelled
        }
    


        backoffice_deletion_approval_decision {
            approved approved
rejected rejected
        }
    


        backoffice_database_backup_status {
            pending pending
success success
failed failed
        }
    


        backoffice_database_backup_source {
            cron cron
manual manual
        }
    


        subscription_status {
            trial trial
active active
past_due past_due
suspended suspended
canceled canceled
        }
    


        subscription_plan {
            free_trial free_trial
manager_base manager_base
with_operators with_operators
        }
    


        subscription_lifecycle_event {
            contracted contracted
renewed renewed
plan_changed plan_changed
addon_purchased addon_purchased
overdue overdue
reduced reduced
cut cut
restored restored
free_access_granted free_access_granted
level_transition level_transition
        }
    


        pending_action_type {
            create_team create_team
add_member add_member
add_user add_user
transfer_team transfer_team
update_subscription_credits update_subscription_credits
upgrade_subscription_cycle upgrade_subscription_cycle
        }
    


        pending_action_status {
            pending pending
applied applied
failed failed
canceled canceled
        }
    


        platform_purchase_type {
            email_credits email_credits
feature_addon feature_addon
radar_self_service radar_self_service
radar_managed radar_managed
subscription_capacity subscription_capacity
        }
    


        platform_purchase_status {
            pending pending
awaiting_payment awaiting_payment
paid paid
failed failed
canceled canceled
        }
    


        asaas_notification_backfill_status {
            pending pending
completed completed
failed failed
        }
    


        notification_type {
            ACTIVITY_MENTION ACTIVITY_MENTION
ACTIVITY_REACTION ACTIVITY_REACTION
TEAM_MEMBER_ADDED TEAM_MEMBER_ADDED
TEAM_MEMBER_REMOVED TEAM_MEMBER_REMOVED
LEAD_SCHEDULE_CREATED LEAD_SCHEDULE_CREATED
LEAD_PROPOSAL_PENDING LEAD_PROPOSAL_PENDING
GOOGLE_CONNECTION_BROKEN GOOGLE_CONNECTION_BROKEN
LEAD_TRANSFER_ACTIVATED LEAD_TRANSFER_ACTIVATED
MEETING_REMINDER MEETING_REMINDER
LEAD_TRANSFER_SCHEDULE_FAILED LEAD_TRANSFER_SCHEDULE_FAILED
MEETING_FOLLOW_UP_DIGEST MEETING_FOLLOW_UP_DIGEST
BETHANIA_AUTH_CODE BETHANIA_AUTH_CODE
EMAIL_IMPORT_COMPLETED EMAIL_IMPORT_COMPLETED
EMAIL_CAMPAIGN_DISPATCH_FAILED EMAIL_CAMPAIGN_DISPATCH_FAILED
EMAIL_SENDING_HEALTH_CHANGED EMAIL_SENDING_HEALTH_CHANGED
AUTOMATION_RULE AUTOMATION_RULE
WEBHOOK_AUTO_PAUSED WEBHOOK_AUTO_PAUSED
LEAD_DOCUMENT_UPLOADED LEAD_DOCUMENT_UPLOADED
LEAD_DOCUMENT_REQUEST_COMPLETED LEAD_DOCUMENT_REQUEST_COMPLETED
STUDIO_DOMAIN_DNS_ACTION_REQUIRED STUDIO_DOMAIN_DNS_ACTION_REQUIRED
STUDIO_DOMAIN_DNS_RECOVERED STUDIO_DOMAIN_DNS_RECOVERED
LEAD_NEEDS_RESCHEDULE LEAD_NEEDS_RESCHEDULE
LEAD_FOLLOW_UP_REMINDER LEAD_FOLLOW_UP_REMINDER
LEAD_ORPHANED LEAD_ORPHANED
TEAM_EXPORT_READY TEAM_EXPORT_READY
TEAM_EXPORT_FAILED TEAM_EXPORT_FAILED
LEAD_DELETION_BURST LEAD_DELETION_BURST
        }
    


        team_webhook_direction {
            inbound inbound
outbound outbound
        }
    


        team_webhook_status {
            active active
paused paused
disabled disabled
        }
    


        team_webhook_destination_preset {
            generic generic
slack slack
teams teams
zapier zapier
        }
    


        team_webhook_event_key {
            lead_created lead_created
lead_status_changed lead_status_changed
lead_assigned lead_assigned
appointment_created appointment_created
appointment_reminder appointment_reminder
activity_created activity_created
landing_analytics_event landing_analytics_event
        }
    


        team_webhook_log_result {
            success success
failure failure
rejected rejected
        }
    


        team_webhook_outbox_status {
            pending pending
processing processing
delivered delivered
failed failed
cancelled cancelled
        }
    


        team_webhook_inbound_event_status {
            pending pending
processing processing
processed processed
failed failed
        }
    


        team_api_resource_status {
            active active
inactive inactive
        }
    


        team_automation_trigger_type {
            lead_created lead_created
status_changed status_changed
lead_idle_in_status lead_idle_in_status
meeting_scheduled meeting_scheduled
meeting_no_show meeting_no_show
        }
    


        team_automation_action_type {
            send_whatsapp_message send_whatsapp_message
send_email send_email
create_notification create_notification
assign_operator assign_operator
        }
    


        team_automation_run_status {
            success success
failed failed
skipped skipped
        }
    


        web_push_consent_status {
            accepted accepted
declined declined
dismissed dismissed
        }
    


        studio_webhook_token_expiry_mode {
            hours_24 hours_24
months_6 months_6
indeterminate indeterminate
        }
    


        portfolio_status {
            active active
pending pending
canceled canceled
        }
    


        portfolio_source {
            crm crm
manual manual
brokerage_transfer brokerage_transfer
        }
    


        renewal_status {
            to_renew to_renew
contacted contacted
proposal proposal
renewed renewed
lost lost
        }
    


        subscription_cycle {
            MONTHLY MONTHLY
QUARTERLY QUARTERLY
SEMIANNUALLY SEMIANNUALLY
YEARLY YEARLY
        }
    


        contract_type {
            individual individual
corporate corporate
adhesion adhesion
        }
    


        email_credit_plan {
            starter starter
plus plus
pro pro
upgrade upgrade
business business
        }
    


        email_credit_subscription_status {
            active active
suspended suspended
canceled canceled
        }
    


        email_campaign_status {
            draft draft
scheduled scheduled
sending sending
sent sent
partially_sent partially_sent
canceled canceled
failed failed
archived archived
        }
    


        email_campaign_dispatch_status {
            sending sending
completed completed
failed failed
        }
    


        email_campaign_batch_idempotency_scheme {
            positional positional
contentHash contentHash
        }
    


        email_log_status {
            queued queued
sent sent
delivered delivered
opened opened
clicked clicked
bounced bounced
complained complained
suppressed suppressed
failed failed
        }
    


        email_log_category {
            campaign campaign
meeting_invite meeting_invite
schedule_notification schedule_notification
transactional transactional
other other
        }
    


        email_event_type {
            sent sent
delivered delivered
opened opened
clicked clicked
bounced bounced
complained complained
suppressed suppressed
delivery_delayed delivery_delayed
unsubscribed unsubscribed
failed failed
        }
    


        email_sending_health_status {
            healthy healthy
warned warned
paused paused
suspended suspended
        }
    


        email_import_risk_level {
            low low
medium medium
high high
        }
    


        corretor_studio_health_plan_network_kind {
            HOSPITAL HOSPITAL
LAB LAB
        }
    


        corretor_studio_plan_quote_source {
            simulator simulator
public_lead_form public_lead_form
        }
    


        BackofficeOperationalCapability {
            ASSOCIADOS_QUEUE ASSOCIADOS_QUEUE
MULTISKILL_TRANSFER_ORIGIN MULTISKILL_TRANSFER_ORIGIN
        }
    


        backoffice_proposal_status {
            active active
accepted accepted
expired expired
revoked revoked
        }
    


        LeadDeletionAlertStatus {
            pending pending
sending sending
sent sent
failed failed
        }
    


        AuditEntityType {
            PROFILE PROFILE
TEAM TEAM
TEAM_MEMBER TEAM_MEMBER
PAYMENT_PROVIDER_CONFIG PAYMENT_PROVIDER_CONFIG
LEAD LEAD
        }
    


        AuditAction {
            CREATE CREATE
UPDATE UPDATE
DELETE DELETE
ROLE_CHANGE ROLE_CHANGE
        }
    


        GoogleConnectionEventType {
            STARTED STARTED
SUCCEEDED SUCCEEDED
FAILED FAILED
        }
    


        GoogleConnectionFlow {
            LOGIN LOGIN
ACCOUNT ACCOUNT
BACKOFFICE BACKOFFICE
        }
    


        CommissionInstallmentStatus {
            pending pending
received received
        }
    


        team_registration_request_status {
            pending pending
approved approved
rejected rejected
        }
    


        LeadCustomFieldType {
            text text
number number
date date
select select
multi_select multi_select
boolean boolean
        }
    


        email_contact_radar_sync_outbox_status {
            pending pending
processing processing
sent sent
failed failed
        }
    


        email_orphan_event_status {
            pending pending
processing processing
processed processed
failed failed
skipped skipped
        }
    


        public_form_queue_event_kind {
            metric metric
progress progress
submission submission
        }
    


        public_form_queue_event_failure_status {
            pending pending
processing processing
resolved resolved
failed failed
        }
    


        queue_processing_failure_status {
            pending pending
processing processing
resolved resolved
failed failed
        }
    


        resend_webhook_processing_failure_status {
            pending pending
processing processing
resolved resolved
failed failed
        }
    


        backoffice_subscription_change_order_status {
            draft draft
awaiting_payment awaiting_payment
applied applied
canceled canceled
        }
    


        backoffice_subscription_change_order_override_status {
            not_required not_required
pending pending
approved approved
        }
    


        team_form_domain_status {
            pending pending
verified verified
failed failed
        }
    


        team_landing_domain_status {
            pending pending
verified verified
failed failed
        }
    


        team_studio_domain_status {
            pending pending
verified verified
failed failed
        }
    


        team_studio_dns_audit_status {
            verified verified
pending pending
failed failed
inconclusive inconclusive
        }
    


        radar_identity_type {
            phone phone
email email
document document
lead_id lead_id
email_contact_id email_contact_id
portfolio_id portfolio_id
whatsapp_contact_id whatsapp_contact_id
visitor_session visitor_session
contract_holder contract_holder
contract_dependent contract_dependent
        }
    


        radar_source_type {
            crm_lead crm_lead
portfolio portfolio
email_contact email_contact
email_campaign email_campaign
whatsapp_contact whatsapp_contact
base_import base_import
pixel_hit pixel_hit
lead_finalized lead_finalized
        }
    


        radar_channel {
            email email
whatsapp whatsapp
        }
    


        radar_consent_status {
            allowed allowed
blocked blocked
unknown unknown
        }
    


        radar_consent_reason {
            manual manual
imported imported
unsubscribe unsubscribe
bounce bounce
complaint complaint
opt_out opt_out
missing_identity missing_identity
        }
    


        email_variable_value_source {
            STATIC STATIC
RADAR RADAR
        }
    


        segment_source_type {
            manual manual
campaign campaign
child child
        }
    


        backoffice_bot_channel_type {
            whatsapp whatsapp
        }
    


        backoffice_bot_channel_status {
            pending pending
connected connected
disconnected disconnected
error error
        }
    


        backoffice_bot_auth_challenge_source {
            channel_email channel_email
web_otp web_otp
        }
    


        backoffice_bot_auth_challenge_status {
            pending pending
verified verified
expired expired
failed failed
        }
    


        backoffice_bot_user_link_source {
            channel_email channel_email
web_otp web_otp
        }
    


        backoffice_bot_message_direction {
            inbound inbound
outbound outbound
        }
    


        backoffice_bot_event_outbox_status {
            pending pending
sent sent
failed failed
        }
    


        backoffice_bot_outbound_delivery_status {
            processing processing
completed completed
        }
    


        backoffice_bot_ai_provider {
            groq groq
ollama ollama
        }
    


        backoffice_bot_ai_capability {
            intent_classification intent_classification
response_composition response_composition
clarification clarification
knowledge_answer knowledge_answer
transcription transcription
summarization summarization
evaluation evaluation
embedding embedding
provider_test provider_test
        }
    


        backoffice_bot_ai_interaction_status {
            shadowed shadowed
resolved resolved
clarification_needed clarification_needed
proposal_created proposal_created
confirmed confirmed
executed executed
cancelled cancelled
rejected rejected
fallback fallback
failed failed
        }
    


        backoffice_bot_ai_attempt_status {
            success success
validation_error validation_error
rate_limited rate_limited
timeout timeout
provider_error provider_error
circuit_open circuit_open
skipped skipped
        }
    


        backoffice_bot_ai_action_proposal_status {
            pending pending
confirmed confirmed
executed executed
cancelled cancelled
expired expired
rejected rejected
failed failed
        }
    


        backoffice_bot_ai_feedback_type {
            helpful helpful
unhelpful unhelpful
corrected corrected
confirmed confirmed
cancelled cancelled
        }
    


        backoffice_bot_host_ops_job_type {
            APPLY_ENV APPLY_ENV
RESTART_SERVICE RESTART_SERVICE
IMPORT_WORKFLOWS IMPORT_WORKFLOWS
SYNC_HOST SYNC_HOST
HEALTH HEALTH
        }
    


        backoffice_bot_host_ops_job_status {
            queued queued
running running
succeeded succeeded
failed failed
        }
    


        backoffice_bot_host_apply_status {
            never never
succeeded succeeded
failed failed
        }
    


        PublicFormStatus {
            draft draft
published published
archived archived
        }
    


        landing_page_status {
            draft draft
published published
archived archived
        }
    


        PublicFormApprovalStatus {
            draft draft
pending_approval pending_approval
approved approved
rejected rejected
        }
    


        PublicFormQuestionType {
            text text
textarea textarea
email email
phone phone
number number
currency currency
date date
url url
single_choice single_choice
multiple_choice multiple_choice
boolean boolean
health_plan health_plan
crm_field crm_field
custom_field custom_field
scheduling scheduling
consent consent
calculation calculation
        }
    


        PublicFormMappingTarget {
            native_field native_field
custom_field custom_field
notes notes
history history
        }
    


        PublicFormRuleOperator {
            equals equals
not_equals not_equals
contains contains
selected selected
not_selected not_selected
        }
    


        PublicFormRuleAction {
            show show
skip skip
jump_to jump_to
        }
    


        PublicFormSubmissionStatus {
            processing processing
completed completed
failed failed
        }
    


        PublicFormCompletionStatus {
            initial initial
partial partial
complete complete
        }
    


        PublicFormMetricType {
            form_viewed form_viewed
form_started form_started
question_viewed question_viewed
question_answered question_answered
question_skipped question_skipped
form_completed form_completed
lead_created lead_created
lead_attached lead_attached
lead_discarded lead_discarded
meeting_scheduled meeting_scheduled
page_viewed page_viewed
page_advanced page_advanced
page_returned page_returned
question_focused question_focused
form_submit_attempted form_submit_attempted
form_validation_failed form_validation_failed
form_submit_failed form_submit_failed
form_exit_intent form_exit_intent
form_abandoned form_abandoned
form_resumed form_resumed
        }
    


        public_form_journey_state {
            active active
abandoned abandoned
completed completed
        }
    


        backoffice_lead_extraction_status {
            PENDING PENDING
RUNNING RUNNING
DONE DONE
ERROR ERROR
        }
    


        backoffice_company_type {
            MEI MEI
ME ME
EPP EPP
EI EI
EIRELI EIRELI
SLU SLU
LTDA LTDA
SA SA
SS SS
OUTROS OUTROS
        }
    


        lead_document_request_status {
            pending pending
partially_filled partially_filled
completed completed
        }
    


        backoffice_coupon_discount_type {
            percent percent
fixed fixed
        }
    


        backoffice_event_notifier_delivery_status {
            pending pending
processing processing
sent sent
failed failed
        }
    


        whatsapp_studio_connection_status {
            disconnected disconnected
connecting connecting
connected connected
logged_out logged_out
qrcode_timeout qrcode_timeout
        }
    


        whatsapp_studio_message_direction {
            inbound inbound
outbound outbound
        }
    


        whatsapp_studio_message_type {
            text text
image image
audio audio
video video
document document
        }
    


        whatsapp_studio_message_status {
            pending pending
sent sent
delivered delivered
read read
failed failed
        }
    


        WhatsAppStudioTranscriptionStatus {
            pending pending
processing processing
completed completed
failed failed
        }
    


        StudioMeetRoomStatus {
            scheduled scheduled
live live
ended ended
cancelled cancelled
        }
    


        StudioMeetModerationAction {
            mute_audio mute_audio
mute_video mute_video
kick kick
        }
    


        dialer_license_seat_status {
            AVAILABLE AVAILABLE
ASSIGNED ASSIGNED
SUSPENDED SUSPENDED
REVOKED REVOKED
        }
    


        dialer_call_direction {
            OUTBOUND OUTBOUND
INBOUND INBOUND
MANUAL MANUAL
        }
    
  "corretor_studio_profiles" {
    String id "🗝️"
    String email 
    Int inviteLinkVersion 
    String supabaseId "❓"
    String fullName "❓"
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    DateTime whatsappPhoneVerifiedAt "❓"
    String cpfCnpj "❓"
    String postalCode "❓"
    String address "❓"
    String addressNumber "❓"
    String neighborhood "❓"
    String complement "❓"
    String city "❓"
    String state "❓"
    String profileIconId "❓"
    String profileIconUrl "❓"
    UserRole role 
    UserFunction functions 
    Boolean isMaster 
    Boolean hasPermanentSubscription 
    Boolean hasUnlimitedUsers 
    Boolean hasMonthlyPixOffer 
    Boolean multiskillEnabled 
    String asaasCustomerId "❓"
    AsaasAccount asaasCustomerAccount 
    String subscriptionId "❓"
    SubscriptionStatus subscriptionStatus "❓"
    SubscriptionPlan subscriptionPlan "❓"
    Int operatorCount 
    DateTime subscriptionStartDate "❓"
    DateTime subscriptionEndDate "❓"
    DateTime trialEndDate "❓"
    String asaasSubscriptionId "❓"
    AsaasAccount asaasSubscriptionAccount 
    DateTime subscriptionNextDueDate "❓"
    String subscriptionCycle "❓"
    String activeTeamId "❓"
    String timezone 
    DateTime deletedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "password_reset_flows" {
    String id "🗝️"
    String recipientEmail 
    String dispatchId "❓"
    String resendEmailId "❓"
    PasswordResetFlowStatus status 
    String ipHash "❓"
    String userAgent "❓"
    String originScreen "❓"
    DateTime requestedAt 
    DateTime linkGeneratedAt "❓"
    DateTime emailSentAt "❓"
    DateTime tokenVerifiedAt "❓"
    DateTime completedAt "❓"
    DateTime expiresAt "❓"
    String failureCode "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "password_reset_events" {
    String id "🗝️"
    PasswordResetEventType type 
    DateTime occurredAt 
    String requestId "❓"
    String failureCode "❓"
    String ipHash "❓"
    String userAgent "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_health_plan_options" {
    String id "🗝️"
    String name 
    String normalizedName 
    Boolean isActive 
    Boolean isDefault 
    String iconUrl "❓"
    DateTime createdAt 
    DateTime updatedAt 
    DateTime activatedAt "❓"
    DateTime deactivatedAt "❓"
    }
  

  "corretor_studio_health_plan_operators" {
    String id "🗝️"
    String name 
    String logoPath 
    }
  

  "corretor_studio_health_plan_tables" {
    String id "🗝️"
    String chave 
    String estado 
    String cidade 
    String produto 
    Int planoId 
    String plano 
    String tabela 
    String acomodacao 
    String contratacao 
    String contratacaoPainel 
    String coparticipacao 
    String coparticipacaoTabela 
    Boolean aceitaMei 
    Boolean remissao 
    Int vidasMin 
    Int vidasMinPainel 
    Int vidasMax 
    Json precos 
    Json regras 
    }
  

  "corretor_studio_health_plan_rule_texts" {
    String id "🗝️"
    String texto 
    }
  

  "corretor_studio_health_plan_providers" {
    Int id "🗝️"
    String nome 
    String bairro "❓"
    String cidade "❓"
    String uf "❓"
    String regiao "❓"
    String endereco "❓"
    String site "❓"
    }
  

  "corretor_studio_health_plan_network_entries" {
    String id "🗝️"
    Int planoId 
    HealthPlanNetworkKind kind 
    String atendimento 
    }
  

  "corretor_studio_health_plan_catalog_imports" {
    String id "🗝️"
    String source 
    DateTime generatedAt 
    Json counts 
    DateTime importedAt 
    }
  

  "corretor_studio_plan_quotes" {
    String id "🗝️"
    String nome 
    Json state 
    Json resumo "❓"
    PlanQuoteSource source 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_plan_quote_shares" {
    String id "🗝️"
    String token 
    Json payload 
    DateTime createdAt 
    DateTime expiresAt "❓"
    }
  

  "backoffice_users" {
    String id "🗝️"
    String email 
    Boolean fullAccess 
    Boolean isActive 
    Boolean isSdr 
    Boolean isCloser 
    String timezone 
    String mailboxStatus 
    String mailboxAddress "❓"
    DateTime mailboxProvisionedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_deletion_requests" {
    String id "🗝️"
    BackofficeDeletionRequestType type 
    String targetId 
    BackofficeDeletionRequestStatus status 
    String reason "❓"
    Json snapshot "❓"
    DateTime createdAt 
    DateTime updatedAt 
    DateTime executedAt "❓"
    }
  

  "backoffice_deletion_approvals" {
    String id "🗝️"
    BackofficeDeletionApprovalDecision decision 
    DateTime createdAt 
    }
  

  "backoffice_deletion_audit_logs" {
    String id "🗝️"
    BackofficeDeletionEntityType entityType 
    String entityId 
    String action 
    Json payload "❓"
    DateTime createdAt 
    }
  

  "backoffice_database_backups" {
    String id "🗝️"
    DateTime startedAt 
    DateTime finishedAt "❓"
    BackofficeDatabaseBackupStatus status 
    BackofficeDatabaseBackupSource source 
    String triggeredByProfileId "❓"
    String filePath "❓"
    String fileName "❓"
    BigInt sizeBytes "❓"
    String checksumSha256 "❓"
    String storageSyncPath "❓"
    String errorMessage "❓"
    String googleDriveFileId "❓"
    String googleDriveDownloadUrl "❓"
    DateTime createdAt 
    }
  

  "backoffice_banned_users" {
    String id "🗝️"
    String supabaseId "❓"
    String email 
    String fullName "❓"
    String reason "❓"
    BackofficeBanStatus status 
    BackofficeBanScope scope 
    DateTime bannedAt 
    DateTime liftedAt "❓"
    String liftReason "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_authorized_sponsors" {
    String id "🗝️"
    Boolean isActive 
    DateTime grantedAt 
    DateTime revokedAt "❓"
    String notes "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "billing_access_graces" {
    String id "🗝️"
    String reason 
    DateTime expiresAt "❓"
    Boolean isActive 
    Boolean allowExpiredMemberProCrm 
    String grantedByProfileId "❓"
    DateTime grantedAt 
    DateTime resolvedAt "❓"
    String resolvedReason "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "invoice_external_payments" {
    String id "🗝️"
    String profile_id 
    String asaas_payment_id 
    AsaasAccount asaas_account 
    String reference 
    String proof_url "❓"
    String additional_proof_urls 
    String operator_id 
    DateTime paid_at 
    Decimal amount 
    DateTime due_date "❓"
    String description "❓"
    String asaas_subscription_id "❓"
    DateTime created_at 
    }
  

  "billing_grace_payments" {
    String id "🗝️"
    String account_id 
    String team_id "❓"
    String subscription_id "❓"
    String cycle 
    Int amount_cents 
    Int effective_price_cents 
    String status 
    String provider 
    String provider_environment 
    String provider_session_id "❓"
    String provider_attempt_id "❓"
    String provider_external_id "❓"
    String idempotency_key 
    Json payment_instructions "❓"
    DateTime quote_expires_at "❓"
    DateTime confirmed_at "❓"
    DateTime completed_at "❓"
    String failure_reason "❓"
    DateTime terms_accepted_at "❓"
    String terms_version "❓"
    String revoked_profile_ids 
    String revoked_team_ids 
    String added_team_names 
    Json added_users 
    Json external_payment "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "team_member_access_emails" {
    String id "🗝️"
    String account_id 
    String team_id "❓"
    String profile_id 
    String dispatch_id 
    String requested_by_profile_id "❓"
    DateTime created_at 
    }
  

  "lead_administrator_interviews" {
    String id "🗝️"
    String lead_id 
    String team_id 
    DateTime scheduled_at 
    String scheduled_local 
    String administrator_name "❓"
    String notes "❓"
    DateTime client_notified_at "❓"
    String updated_by_profile_id "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "lead_follow_up_reminders" {
    String id "🗝️"
    String lead_id 
    String team_id 
    String kind 
    String offset_key 
    DateTime anchor_at 
    DateTime due_at 
    String event_label 
    String owner_profile_id 
    String notify_profile_ids 
    DateTime processed_at "❓"
    String task_id "❓"
    DateTime created_at 
    }
  

  "backoffice_operational_access_grants" {
    String id "🗝️"
    BackofficeOperationalCapability capability 
    Boolean isActive 
    String notes "❓"
    DateTime grantedAt 
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_team_email_limit_grants" {
    String id "🗝️"
    Int maxEmailsPerDay "❓"
    Boolean isActive 
    String notes "❓"
    DateTime grantedAt 
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "google_oauth_connections" {
    String id "🗝️"
    String googleEmail 
    String accessToken "❓"
    String refreshToken "❓"
    DateTime tokenExpiresAt "❓"
    String scopes 
    DateTime lastRefreshedAt "❓"
    String lastRefreshError "❓"
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_clients" {
    String id "🗝️"
    String fullName 
    String email "❓"
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    String cpfCnpj "❓"
    String notes "❓"
    String asaasCustomerId "❓"
    AsaasAccount asaasAccount 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_payments" {
    String id "🗝️"
    String asaasPaymentId "❓"
    AsaasAccount asaasAccount 
    String provider "❓"
    String billingType 
    String status 
    Decimal amount 
    DateTime dueDate "❓"
    String description "❓"
    String invoiceUrl "❓"
    String pixQrCode "❓"
    String pixPayload "❓"
    Json externalPayment "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_contracts" {
    String id "🗝️"
    String title 
    String description "❓"
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_contract_versions" {
    String id "🗝️"
    Int versionNumber 
    String fileName 
    String storagePath 
    Int fileSize 
    String fileType 
    DateTime importedAt 
    String shareTokenHash "❓"
    DateTime shareExpiresAt "❓"
    DateTime shareGeneratedAt "❓"
    }
  

  "backoffice_leads" {
    String id "🗝️"
    String name 
    String email "❓"
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    String cpfCnpj "❓"
    String notes "❓"
    BackofficeLeadStatus status 
    BackofficeLeadOrigin origin 
    String sourceExternalId "❓"
    DateTime meetingDate "❓"
    String meetingTitle "❓"
    String meetingNotes "❓"
    String meetingLink "❓"
    String meetingType "❓"
    String meetingExtraGuests 
    DateTime statusEnteredAt 
    DateTime createdAt 
    DateTime updatedAt 
    String qualification_lead_organization "❓"
    String qualification_avg_users "❓"
    String qualification_profile_fit "❓"
    DateTime deletedAt "❓"
    DateTime purgeAfter "❓"
    }
  

  "backoffice_lead_offers" {
    String id "🗝️"
    String leadNameSnapshot 
    String contactName 
    String contactPhone 
    Json itemsJson 
    DateTime preContractExpiresAt 
    Decimal insuranceAmount "❓"
    String shareTokenHash 
    String tokenPlain "❓"
    DateTime shareExpiresAt 
    DateTime shareGeneratedAt 
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_proposals" {
    String id "🗝️"
    String publicCode 
    String title 
    String recipients 
    Json deliverablesJson 
    String inclusions 
    Int termMonths 
    Int totalCents 
    Int maxInstallments 
    String whatsappPhone 
    String whatsappMessage 
    BackofficeProposalStatus status 
    DateTime expiresAt 
    DateTime sentAt "❓"
    DateTime viewedAt "❓"
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_adhesions" {
    String id "🗝️"
    String fullName 
    String phone 
    String phoneCountry "❓"
    String phoneE164 "❓"
    String email "❓"
    String cpfCnpj "❓"
    String postalCode "❓"
    String address "❓"
    String addressNumber "❓"
    String neighborhood "❓"
    String complement "❓"
    String city "❓"
    String state "❓"
    BackofficeAdhesionPlan plan 
    BackofficeAdhesionBillingCycle cycle 
    String modules 
    Int extraTeams 
    Int extraUsers 
    Decimal monthlyBaseAmount 
    Decimal monthlyExtraTeamsAmount 
    Decimal monthlyExtraUsersAmount 
    Decimal monthlyTotalAmount 
    Decimal totalAmount 
    String tokenHash 
    String tokenPreview 
    DateTime expiresAt 
    BackofficeAdhesionStatus status 
    String tokenPlain "❓"
    String asaasCustomerId "❓"
    String asaasPaymentId "❓"
    String asaasInstallmentId "❓"
    AsaasAccount asaasAccount 
    Decimal discountPercent "❓"
    String discountStatus "❓"
    DateTime discountApprovedAt "❓"
    Decimal negotiatedTotalAmount "❓"
    Int installmentCount "❓"
    String billingType "❓"
    DateTime paymentDueDate "❓"
    String invoiceUrl "❓"
    String bankSlipUrl "❓"
    String pixQrCode "❓"
    String pixPayload "❓"
    DateTime paidAt "❓"
    Json quote_snapshot "❓"
    String quote_hash "❓"
    DateTime quote_created_at "❓"
    DateTime overdueAt "❓"
    DateTime canceledAt "❓"
    String createdProfileId "❓"
    String createdSupabaseId "❓"
    String requestedUserTypeSlug "❓"
    DateTime requestedMemberProAccessExpiresAt "❓"
    Boolean multiskillEnabled 
    Boolean hasUnlimitedUsers 
    Json additional_users_data 
    Json additional_teams_data 
    Json installmentSchedule 
    Json installmentLedger 
    String couponCode "❓"
    BackofficeCouponDiscountType couponDiscountType "❓"
    Decimal couponDiscountValue "❓"
    Decimal couponDiscountAmount "❓"
    Decimal extrasTotalAmount "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_adhesion_payments" {
    String id "🗝️"
    String adhesion_id 
    Int amount_cents 
    String status 
    String provider 
    String provider_environment 
    String provider_session_id "❓"
    String provider_attempt_id "❓"
    String provider_external_id "❓"
    String idempotency_key 
    String payer_name 
    String payer_email 
    String payer_tax_id 
    String payer_cellphone 
    String payer_cellphone_country "❓"
    String payer_cellphone_e164 "❓"
    Json payment_instructions "❓"
    DateTime confirmed_at "❓"
    DateTime completed_at "❓"
    String failure_reason "❓"
    Int ledger_installment_indexes 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "backoffice_leads_schedule" {
    String id "🗝️"
    DateTime date 
    String meetingTitle "❓"
    String notes "❓"
    String meetingLink "❓"
    String meetingType "❓"
    String extraGuests 
    String googleEventId "❓"
    String googleCalendarId "❓"
    BackofficeInviteDispatchStatus inviteDispatchStatus "❓"
    String inviteDispatchProvider "❓"
    Boolean inviteDispatchFallbackUsed 
    DateTime inviteDispatchLastAttemptAt "❓"
    String inviteDispatchLastError "❓"
    Json inviteDispatchLastPayload "❓"
    String publicShareTokenHash "❓"
    DateTime publicShareExpiresAt "❓"
    Boolean isCanceled 
    DateTime canceledAt "❓"
    String canceledByProfileId "❓"
    String cancelReason "❓"
    String createdByProfileId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_dispatches" {
    String id "🗝️"
    String recipientEmail 
    BackofficeEmailRecipientKind recipientKind 
    BackofficeEmailDispatchProvider provider 
    BackofficeEmailDispatchCategory category 
    String subject 
    String htmlContent "❓"
    String textContent "❓"
    String templateName "❓"
    BackofficeEmailDispatchStatus status 
    String resendEmailId "❓"
    String sourceType "❓"
    String sourceId "❓"
    String errorMessage "❓"
    DateTime sentAt "❓"
    DateTime deliveredAt "❓"
    DateTime openedAt "❓"
    DateTime clickedAt "❓"
    DateTime bouncedAt "❓"
    DateTime complainedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_dispatch_events" {
    String id "🗝️"
    BackofficeEmailDispatchEventType type 
    DateTime occurredAt 
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "backoffice_webhook_events" {
    String id "🗝️"
    BackofficeWebhookSource source 
    String eventType "❓"
    Json payload 
    String signature "❓"
    BackofficeWebhookEventStatus status 
    String errorMessage "❓"
    DateTime receivedAt 
    DateTime processedAt "❓"
    }
  

  "backoffice_webhook_tokens" {
    String id "🗝️"
    BackofficeWebhookSource source 
    String tokenHash 
    String tokenCipher 
    String tokenPreview 
    BackofficeWebhookTokenStatus status 
    BackofficeWebhookTokenExpiryMode expiryMode 
    DateTime expiresAt "❓"
    DateTime lastUsedAt "❓"
    String generatedByEmailSnapshot 
    DateTime generatedAt 
    DateTime updatedAt 
    }
  

  "backoffice_webhook_request_logs" {
    String id "🗝️"
    BackofficeWebhookSource source 
    String method 
    String endpoint 
    Int statusCode 
    String resultType 
    Json requestPayload "❓"
    Json responsePayload "❓"
    String errorMessage "❓"
    DateTime createdAt 
    }
  

  "backoffice_cron_executions" {
    String id "🗝️"
    String cronKey 
    String cronPath 
    BackofficeCronStatus status 
    DateTime startedAt 
    DateTime finishedAt "❓"
    Int durationMs "❓"
    String errorSummary "❓"
    String errorDetail "❓"
    Json metadata "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_contact_lists" {
    String id "🗝️"
    String name 
    Boolean isSystemDefault 
    Boolean isArchived 
    Int totalContacts 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_contacts" {
    String id "🗝️"
    String email 
    String name "❓"
    Json customFields "❓"
    Boolean isUnsubscribed 
    Boolean isBounced 
    Boolean isComplained 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_import_jobs" {
    String id "🗝️"
    BackofficeEmailImportSourceFormat sourceFormat 
    String rawContent 
    BackofficeEmailImportJobStatus status 
    Int totalRows 
    Int processedRows 
    Int importedCount 
    Int skippedCount 
    Int errorCount 
    String errorMessage "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_campaigns" {
    String id "🗝️"
    String name 
    BackofficeEmailCampaignType type 
    BackofficeEmailCampaignStatus status 
    String resendTemplateId "❓"
    String resendTemplateName "❓"
    String fromName "❓"
    String fromEmail "❓"
    String replyTo "❓"
    DateTime scheduledAt 
    DateTime sentAt "❓"
    Int totalRecipients 
    Int totalSent 
    Int totalDelivered 
    Int totalOpened 
    Int totalClicked 
    Int totalBounced 
    Int totalComplained 
    Int dispatchCount 
    String errorMessage "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_campaign_dispatches" {
    String id "🗝️"
    Int dispatchNumber 
    String templateSubjectSnapshot 
    String templateHtmlSnapshot 
    String resendTemplateIdSnapshot "❓"
    BackofficeEmailCampaignDispatchStatus status 
    Int totalRecipients 
    Int totalSent 
    Int totalDelivered 
    Int totalOpened 
    Int totalClicked 
    Int totalBounced 
    Int totalComplained 
    String triggeredByBackofficeUserId "❓"
    String errorMessage "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_logs" {
    String id "🗝️"
    String recipientEmail 
    String resendEmailId "❓"
    BackofficeEmailLogStatus status 
    DateTime sentAt "❓"
    DateTime deliveredAt "❓"
    DateTime openedAt "❓"
    DateTime clickedAt "❓"
    DateTime bouncedAt "❓"
    DateTime complainedAt "❓"
    String errorMessage "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_email_events" {
    String id "🗝️"
    BackofficeEmailEventType type 
    DateTime occurredAt 
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "backoffice_email_orphan_events" {
    String id "🗝️"
    String resendEmailId 
    String resendEventType 
    DateTime occurredAt 
    Json tagsHint "❓"
    BackofficeEmailOrphanEventStatus status 
    Int attempts 
    String lastError "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_leads" {
    String id "🗝️"
    String leadCode 
    LeadStatus status "❓"
    String name 
    String email "❓"
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    String cnpj "❓"
    String razaoSocial "❓"
    String age "❓"
    String currentHealthPlan "❓"
    Decimal currentValue "❓"
    String referenceHospital "❓"
    String currentTreatment "❓"
    DateTime meetingDate "❓"
    Int meeting_duration_minutes "❓"
    String meetingTitle "❓"
    String meetingNotes "❓"
    String meetingLink "❓"
    MeetingHeald meetingHeald "❓"
    Boolean meetingPresenceConfirmed 
    DateTime meetingPresenceConfirmedAt "❓"
    String meetingType "❓"
    Boolean isTransfer 
    DateTime followUpAt "❓"
    String followUpNotes "❓"
    LeadStatus followUpSourceStatus "❓"
    String lossReason "❓"
    String lossReasonDetails "❓"
    DateTime statusEnteredAt 
    String notes "❓"
    Decimal ticket "❓"
    DateTime contractDueDate "❓"
    String soldPlan "❓"
    Boolean needsReschedule 
    Boolean isReferral "❓"
    String referrerName "❓"
    String referrerPhone "❓"
    LeadOriginChannel originChannel "❓"
    Json originMetadata "❓"
    DateTime deletedAt "❓"
    DateTime purgeAfter "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_activities" {
    String id "🗝️"
    ActivityType type 
    String body "❓"
    Json payload "❓"
    DateTime createdAt 
    String outcome "❓"
    Int duration "❓"
    DateTime contactDate "❓"
    String contactTime "❓"
    }
  

  "corretor_studio_lead_activity_reactions" {
    String id "🗝️"
    String emoji 
    String emojiUnified 
    DateTime createdAt 
    }
  

  "corretor_studio_lead_deletion_guards" {
    DateTime pausedUntil "❓"
    Int consecutiveSeries 
    Json recentDeletions 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_deletion_bursts" {
    String id "🗝️"
    Int seriesNumber 
    DateTime openedAt 
    DateTime pausedUntil 
    String leadIds 
    String actorProfileIds 
    Json snapshot "❓"
    Boolean alertTriggered 
    DateTime createdAt 
    }
  

  "corretor_studio_lead_deletion_alert_deliveries" {
    String id "🗝️"
    String recipientEmail 
    LeadDeletionAlertStatus status 
    Int attempts 
    String lastError "❓"
    String providerMessageId "❓"
    DateTime nextAttemptAt 
    DateTime sentAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_file_purges" {
    String id "🗝️"
    String leadId 
    String bucket 
    String path 
    Int attempts 
    String lastError "❓"
    DateTime nextAttemptAt 
    DateTime createdAt 
    }
  

  "google_connection_events" {
    String id "🗝️"
    DateTime createdAt 
    GoogleConnectionEventType eventType 
    GoogleConnectionFlow flow 
    String supabaseUserId "❓"
    String googleEmail "❓"
    String errorCode "❓"
    String errorCategory "❓"
    String requestId "❓"
    String dedupeKey "❓"
    Json metadata "❓"
    }
  

  "corretor_studio_audit_logs" {
    String id "🗝️"
    AuditEntityType entityType 
    String entityId 
    AuditAction action 
    Json before "❓"
    Json after "❓"
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_tasks" {
    String id "🗝️"
    String title 
    TaskType taskType 
    String body 
    Boolean isUrgent 
    DateTime startAt "❓"
    DateTime endAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_task_assignees" {
    String id "🗝️"
    TaskAssigneeStatus status 
    String googleEventId "❓"
    String googleCalendarId "❓"
    Boolean googleSynced 
    DateTime assignedAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_leads_schedule" {
    String id "🗝️"
    DateTime date 
    Int meeting_duration_minutes "❓"
    Int noShowCount 
    String meetingTitle "❓"
    String notes "❓"
    String meetingLink "❓"
    String meetingType "❓"
    String extraGuests 
    String googleEventId "❓"
    String googleCalendarId "❓"
    InviteDispatchStatus inviteDispatchStatus "❓"
    Boolean inviteDispatchFallbackUsed 
    DateTime inviteDispatchLastAttemptAt "❓"
    String inviteDispatchLastError "❓"
    Json inviteDispatchLastPayload "❓"
    String publicShareTokenHash "❓"
    DateTime publicShareExpiresAt "❓"
    DateTime reminder30MinSentAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_schedule_rsvp_links" {
    String id "🗝️"
    String attendeeEmail 
    String attendeeName "❓"
    String tokenHash 
    String responseStatus "❓"
    DateTime responseUpdatedAt "❓"
    DateTime expiresAt 
    DateTime createdAt 
    }
  

  "corretor_studio_public_schedule_event_outbox" {
    String id "🗝️"
    String eventType 
    String idempotencyKey 
    Json payload 
    String status 
    Int attemptCount 
    DateTime nextAttemptAt 
    String lastError "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_finalized" {
    String id "🗝️"
    DateTime finalizedDateAt 
    DateTime startDateAt 
    Int duration 
    Decimal amount 
    ContractType contractType 
    String notes "❓"
    String operadora "❓"
    String productName "❓"
    String contractFileUrl "❓"
    String contractStoragePath "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_commission_entry" {
    String id "🗝️"
    String clientName 
    String operadora 
    String origin "❓"
    String production "❓"
    Decimal saleAmount 
    Decimal commissionPercent 
    DateTime startDate 
    Boolean isAdvanced 
    Decimal advanceFeePercent "❓"
    String notes "❓"
    String createdBy "❓"
    String updatedBy "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_commission_installment" {
    String id "🗝️"
    Int number 
    Decimal percent 
    Decimal amount 
    DateTime dueMonth 
    CommissionInstallmentStatus status 
    DateTime receivedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_finalized_holders" {
    String id "🗝️"
    String name 
    String razaoSocial "❓"
    DateTime birthDate 
    String document 
    String cnpj "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_finalized_dependents" {
    String id "🗝️"
    String name 
    DateTime birthDate 
    String parentesco 
    String document "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_portfolio" {
    String id "🗝️"
    PortfolioStatus portfolioStatus 
    RenewalStatus renewalStatus 
    Decimal renewalAmount "❓"
    PortfolioSource source 
    String note "❓"
    DateTime lastContactAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_attachments" {
    String id "🗝️"
    String fileName 
    String fileUrl 
    String storagePath 
    String fileType 
    Int fileSize 
    DateTime uploadedAt 
    }
  

  "corretor_studio_lead_proposal_reviews" {
    String id "🗝️"
    LeadProposalReviewStatus status 
    String criticizedTitle "❓"
    String criticizedMessage "❓"
    DateTime criticizedAt "❓"
    DateTime saleRegisteredAt "❓"
    Json salePayload "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_required_documents" {
    String id "🗝️"
    LeadRequiredDocumentType documentType 
    LeadRequiredDocumentStatus status 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_pending_operators" {
    String id "🗝️"
    String name 
    String email 
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    String role 
    UserFunction functions 
    String paymentId "❓"
    AsaasAccount asaasAccount 
    String subscriptionId "❓"
    String paymentStatus 
    String paymentMethod 
    Boolean operatorCreated 
    String operatorId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_teams" {
    String id "🗝️"
    String name 
    Boolean isDefault 
    Int meeting_duration_minutes 
    Boolean lead_form_quote_enabled 
    String color "❓"
    String icon "❓"
    DateTime deletedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "team_registration_links" {
    String id "🗝️"
    String token 
    String account_id 
    String team_id 
    String created_by_profile_id "❓"
    DateTime expires_at 
    DateTime canceled_at "❓"
    DateTime created_at 
    }
  

  "team_registration_requests" {
    String id "🗝️"
    String link_id 
    String account_id 
    String team_id 
    String full_name 
    String email 
    String phone 
    TeamRegistrationRequestStatus status 
    String reviewed_by_profile_id "❓"
    DateTime reviewed_at "❓"
    DateTime created_at 
    }
  

  "corretor_studio_team_filter_presets" {
    String id "🗝️"
    String name 
    String description "❓"
    Json queryJson 
    FilterPresetScope scope 
    FilterPresetVisibility visibility 
    DateTime lastUsedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_status_rules" {
    String id "🗝️"
    TeamStatusRuleType type 
    LeadStatus targetStatus 
    LeadStatus requiredStatus "❓"
    Int leadTimeValue "❓"
    TeamLeadTimeUnit leadTimeUnit "❓"
    Boolean requireConfirmation 
    String confirmationMessage "❓"
    Boolean isEnabled 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_custom_field_definitions" {
    String id "🗝️"
    String key 
    String label 
    LeadCustomFieldType type 
    Json options "❓"
    Boolean isRequired 
    Int displayOrder 
    Boolean isActive 
    Boolean showOnPublicForm 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_custom_field_values" {
    String id "🗝️"
    Json value 
    DateTime updatedAt 
    DateTime createdAt 
    }
  

  "corretor_studio_team_automation_rules" {
    String id "🗝️"
    String name 
    String description "❓"
    TeamAutomationTriggerType triggerType 
    Json triggerConfig 
    TeamAutomationActionType actionType 
    Json actionConfig 
    Boolean isEnabled 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_automation_run_logs" {
    String id "🗝️"
    String leadId "❓"
    String dedupeKey 
    TeamAutomationRunStatus status 
    String errorMessage "❓"
    Json payload "❓"
    DateTime executedAt 
    }
  

  "corretor_studio_team_studio_webhook_configs" {
    String id "🗝️"
    String tokenHash 
    String tokenCipher "❓"
    String tokenPreview 
    StudioWebhookTokenExpiryMode expiryMode 
    DateTime expiresAt "❓"
    DateTime lastUsedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_studio_webhook_request_logs" {
    String id "🗝️"
    String method 
    String endpoint 
    Int statusCode 
    String resultType 
    Json requestPayload "❓"
    Json responsePayload "❓"
    String errorMessage "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_mcp_oauth_clients" {
    String id "🗝️"
    String clientId 
    String clientSecret "❓"
    String name 
    String redirectUris 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_mcp_oauth_grants" {
    String id "🗝️"
    String teamIds 
    String resource "❓"
    String scopes 
    String refreshTokenHash "❓"
    DateTime revokedAt "❓"
    DateTime lastUsedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_mcp_oauth_codes" {
    String id "🗝️"
    String codeHash 
    String teamIds 
    String redirectUri 
    String resource "❓"
    String codeChallenge 
    String scopes 
    DateTime expiresAt 
    DateTime consumedAt "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_team_radar_pixel_configs" {
    String id "🗝️"
    String publicToken 
    String allowedOrigins 
    DateTime lastUsedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_radar_pixel_hit_logs" {
    String id "🗝️"
    String eventType 
    String visitorSession 
    String origin "❓"
    String userAgent "❓"
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_team_webhooks" {
    String id "🗝️"
    TeamWebhookDirection direction 
    TeamWebhookStatus status 
    String name 
    Int contractVersion 
    String scopes 
    String defaultAssigneeProfileIds 
    String lastAssignedProfileId "❓"
    String defaultMeetingLink "❓"
    String targetUrl "❓"
    TeamWebhookDestinationPreset destinationPreset "❓"
    TeamWebhookEventKey selectedEvents 
    Int failureStreak 
    Int failureThreshold 
    DateTime pausedAt "❓"
    String pauseReason "❓"
    String tokenHash "❓"
    String tokenCipher "❓"
    String tokenPreview "❓"
    String signingSecretCipher "❓"
    String signingSecretPreview "❓"
    StudioWebhookTokenExpiryMode expiryMode "❓"
    DateTime expiresAt "❓"
    DateTime lastUsedAt "❓"
    DateTime lastSuccessAt "❓"
    DateTime lastFailureAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_webhook_event_logs" {
    String id "🗝️"
    TeamWebhookDirection direction 
    TeamWebhookLogResult result 
    TeamWebhookEventKey eventKey "❓"
    String method "❓"
    String endpoint "❓"
    Int statusCode "❓"
    Json requestPayload "❓"
    Json responsePayload "❓"
    String errorMessage "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_team_webhook_inbound_events" {
    String id "🗝️"
    Int contractVersion 
    String idempotencyKey "❓"
    String requestHash 
    Json payload 
    TeamWebhookInboundEventStatus status 
    Int attemptCount 
    DateTime nextAttemptAt 
    DateTime lockedAt "❓"
    String resultCode "❓"
    String leadId "❓"
    Json result "❓"
    Boolean idempotencyKeyReused 
    String lastError "❓"
    DateTime receivedAt 
    DateTime processedAt "❓"
    }
  

  "corretor_studio_lead_reschedule_alerts" {
    String id "🗝️"
    String reasonCode 
    DateTime requestedStartsAt "❓"
    String requestedCloserId "❓"
    String conflictingLeadId "❓"
    Json suggestedSlots 
    String sourceEventId "❓"
    DateTime createdAt 
    DateTime resolvedAt "❓"
    }
  

  "corretor_studio_team_api_resource_activations" {
    String id "🗝️"
    String resourceSlug 
    TeamApiResourceStatus status 
    String tokenHash 
    String tokenPreview 
    Json config 
    DateTime expiresAt "❓"
    DateTime lastUsedAt "❓"
    String activatedByProfileId 
    String updatedByProfileId 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_api_request_logs" {
    String id "🗝️"
    String resourceSlug 
    String activationId "❓"
    Int statusCode 
    String errorCode "❓"
    String requestedDate "❓"
    Int durationMs "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_team_webhook_outbox" {
    String id "🗝️"
    TeamWebhookEventKey eventKey 
    Json payload 
    TeamWebhookOutboxStatus status 
    Int attemptCount 
    DateTime nextAttemptAt 
    String lastError "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_notifications" {
    String id "🗝️"
    NotificationType type 
    String message 
    Json metadata "❓"
    Boolean isRead 
    DateTime readAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "meeting_follow_up_digest_logs" {
    String id "🗝️"
    DateTime digestDate 
    DateTime sentAt 
    Int leadCount 
    String channel 
    DateTime createdAt 
    }
  

  "bethania_verification_challenges" {
    String id "🗝️"
    String phone 
    String phoneCountry "❓"
    String phoneE164 "❓"
    String codeHash 
    DateTime expiresAt 
    Int attempts 
    DateTime consumedAt "❓"
    DateTime createdAt 
    }
  

  "bethania_sender_configs" {
    String id "🗝️"
    String webhookUrl 
    String signingSecret "❓"
    DateTime updatedAt 
    }
  

  "bethania_global_controls" {
    String id "🗝️"
    Boolean paused 
    DateTime updatedAt 
    }
  

  "bethania_event_controls" {
    String eventType "🗝️"
    Boolean paused 
    DateTime updatedAt 
    }
  

  "bethania_outbox" {
    String id "🗝️"
    String idempotencyKey 
    String eventType 
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    String message "❓"
    BethaniaOutboxStatus status 
    Int attempts 
    DateTime nextAttemptAt 
    DateTime lockedAt "❓"
    String lastErrorCode "❓"
    DateTime createdAt 
    DateTime deliveredAt "❓"
    }
  

  "bethania_delivery_logs" {
    String id "🗝️"
    String eventType 
    BethaniaOutboxStatus status 
    String errorCode "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_profile_web_push_subscriptions" {
    String id "🗝️"
    String endpoint 
    String p256dh 
    String auth 
    String userAgent "❓"
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_profile_web_push_consents" {
    String id "🗝️"
    WebPushConsentStatus status 
    String consentVersion 
    DateTime consentedAt "❓"
    DateTime declinedAt "❓"
    DateTime dismissedAt "❓"
    String source "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_platform_purchases" {
    String id "🗝️"
    String profile_id 
    String team_id "❓"
    String product_slug 
    PlatformPurchaseType purchase_type 
    PlatformPurchaseStatus status 
    String billing_type "❓"
    Decimal amount 
    Int quantity "❓"
    String description "❓"
    Json metadata "❓"
    String asaas_payment_id "❓"
    AsaasAccount asaas_account 
    String asaas_customer_id "❓"
    String external_reference 
    DateTime paid_at "❓"
    DateTime applied_at "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "corretor_studio_asaas_notification_backfill" {
    String asaas_customer_id "🗝️"
    AsaasNotificationBackfillStatus status 
    String last_error "❓"
    DateTime completed_at "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "corretor_studio_pending_actions" {
    String id "🗝️"
    PendingActionType actionType 
    PendingActionStatus status 
    Json payload 
    String checkoutId "❓"
    String paymentId "❓"
    AsaasAccount asaasAccount "❓"
    String provider "❓"
    String provider_environment "❓"
    String provider_session_id "❓"
    String provider_attempt_id "❓"
    String provider_external_id "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_members" {
    String id "🗝️"
    UserRole role 
    UserFunction functions 
    Boolean canCreateAccountUsers 
    Boolean canManageAccountTeams 
    Boolean canTransferAccountLeads 
    Boolean canViewAllTeams 
    Boolean canManageTeamWhatsApp 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_transfer_routes" {
    String id "🗝️"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_transfers" {
    String id "🗝️"
    String fromManagerId 
    String toManagerId 
    Boolean transferTagUsed 
    DateTime preScheduledAt "❓"
    Boolean scheduledAtTransfer 
    DateTime createdAt 
    }
  

  "corretor_studio_email_credit_subscriptions" {
    String id "🗝️"
    EmailCreditPlan plan 
    Int monthlyCredits 
    EmailCreditSubscriptionStatus status 
    DateTime currentPeriodStart 
    DateTime currentPeriodEnd 
    DateTime canceledAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_credit_payment_grants" {
    String id "🗝️"
    String teamId 
    EmailCreditPlan plan 
    String paymentId 
    AsaasAccount asaasAccount 
    String checkoutId "❓"
    Int monthlyCredits 
    DateTime createdAt 
    }
  

  "corretor_studio_email_credit_usages" {
    String id "🗝️"
    DateTime periodStart 
    DateTime periodEnd 
    Int creditsUsed 
    Int overageCount 
    Decimal overageCharged 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_email_campaign_limit_grants" {
    String id "🗝️"
    Int maxEmailsPerDay "❓"
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_templates" {
    String id "🗝️"
    String name 
    String subject 
    String previewText "❓"
    Json mailyJson "❓"
    String html "❓"
    String editorMode 
    Json variables "❓"
    Int versionNumber 
    Boolean isCurrentPublished 
    String status 
    DateTime publishedAt "❓"
    Boolean isArchived 
    String approvalStatus 
    DateTime approvedAt "❓"
    DateTime rejectedAt "❓"
    String reviewNote "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_template_history" {
    String id "🗝️"
    String eventType 
    String description "❓"
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_email_contact_lists" {
    String id "🗝️"
    String name 
    String description "❓"
    String csvStoragePath "❓"
    Int totalContacts 
    Boolean isSystemDefault 
    Boolean isBlocklist 
    Boolean isArchived 
    Boolean isQuarantined 
    DateTime quarantinedAt "❓"
    String quarantineReason "❓"
    DateTime quarantineReleasedAt "❓"
    String quarantineReleasedBy "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_import_jobs" {
    String id "🗝️"
    String importId 
    String sourceFormat 
    String storagePath 
    String status 
    Int totalRows 
    Int processedRows 
    Int importedCount 
    Int updatedCount 
    Int skippedCount 
    Json skippedIssues "❓"
    Json failedBatches "❓"
    Int batchSize 
    Json attemptsByBatch "❓"
    Json validationCounts "❓"
    EmailImportRiskLevel riskLevel "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_contacts" {
    String id "🗝️"
    String email 
    String name "❓"
    Json customFields "❓"
    Boolean isUnsubscribed 
    Boolean isBounced 
    Boolean isComplained 
    String blockReason "❓"
    DateTime blockedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_contact_radar_sync_outbox" {
    String id "🗝️"
    EmailContactRadarSyncOutboxStatus status 
    Int generation 
    Int attemptCount 
    DateTime nextAttemptAt 
    String lastError "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_campaigns" {
    String id "🗝️"
    String name 
    String description "❓"
    String radarSegmentSlug "❓"
    Int subCampaignIndex "❓"
    String audienceContactIds 
    String source_contact_list_ids 
    EmailCampaignStatus status 
    DateTime scheduledAt "❓"
    DateTime sentAt "❓"
    Int totalRecipients 
    Int totalSent 
    Int totalDelivered 
    Int totalOpened 
    Int totalOpenedHuman 
    Int totalClicked 
    Int totalBounced 
    Int dispatchCount 
    Int totalComplained 
    String errorMessage "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_campaign_dispatches" {
    String id "🗝️"
    Int dispatchNumber 
    Int templateVersionNumber 
    String templateName 
    String templateSubject 
    String templateHtml 
    String contactListName "❓"
    String radarSegmentSlug "❓"
    DateTime dispatchedAt 
    Int totalRecipients 
    Int totalSent 
    Int totalDelivered 
    Int totalOpened 
    Int totalOpenedHuman 
    Int totalClicked 
    Int totalBounced 
    Int totalComplained 
    EmailCampaignDispatchStatus status 
    EmailCampaignBatchIdempotencyScheme batchIdempotencyScheme 
    Boolean retryFailedOnly 
    Int reservedCredits 
    Boolean hasCampaignsBetaAccess 
    Int materializeSourceOffset 
    String errorMessage "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_logs" {
    String id "🗝️"
    String resendEmailId "❓"
    String recipientEmail 
    String recipientName "❓"
    String subject 
    EmailLogCategory category 
    String sourceType "❓"
    String sourceId "❓"
    EmailLogStatus status 
    DateTime sentAt "❓"
    DateTime deliveredAt "❓"
    DateTime openedAt "❓"
    DateTime humanOpenedAt "❓"
    DateTime clickedAt "❓"
    DateTime bouncedAt "❓"
    DateTime complainedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_events" {
    String id "🗝️"
    EmailEventType type 
    DateTime occurredAt 
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "email_orphan_events" {
    String id "🗝️"
    String resendEmailId 
    String resendEventType 
    DateTime occurredAt 
    Json tagsHint "❓"
    Json originHint "❓"
    EmailOrphanEventStatus status 
    Int attempts 
    String lastError "❓"
    DateTime processedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_resend_webhook_processing_failures" {
    String id "🗝️"
    String svixId 
    String eventType 
    Json payload 
    ResendWebhookProcessingFailureStatus status 
    Int attemptCount 
    DateTime nextAttemptAt 
    String lastError "❓"
    String failureReason "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_queue_event_failures" {
    String id "🗝️"
    PublicFormQueueEventKind kind 
    String idempotencyKey 
    Json payload 
    PublicFormQueueEventFailureStatus status 
    Int attemptCount 
    DateTime nextAttemptAt 
    String lastError "❓"
    String failureReason "❓"
    String eventId "❓"
    Int schemaVersion "❓"
    String topic "❓"
    String failureStage "❓"
    String lastErrorCode "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_queue_processing_failures" {
    String id "🗝️"
    String topic 
    String idempotencyKey 
    Json payload 
    QueueProcessingFailureStatus status 
    Int attemptCount 
    DateTime nextAttemptAt 
    String lastError "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_products" {
    String id "🗝️"
    String name 
    String featureSlugs 
    String description "❓"
    BackofficeProductType type 
    BackofficeProductBillingMode billingMode 
    Decimal priceMonthly "❓"
    Decimal priceQuarterly "❓"
    Decimal priceQuadrimester "❓"
    Decimal priceSemiannual "❓"
    Decimal priceAnnual "❓"
    Decimal priceLifetime "❓"
    Boolean isDefault 
    Boolean isActive 
    Boolean backofficeOnly 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_subscription_change_orders" {
    String id "🗝️"
    BackofficeSubscriptionChangeOrderStatus status 
    BackofficeAdhesionBillingCycle currentCycle "❓"
    Decimal currentChargedAmount "❓"
    DateTime currentPeriodEnd "❓"
    BackofficeAdhesionBillingCycle targetCycle 
    Decimal listAmount 
    Decimal proratedAmount 
    Decimal overrideAmount "❓"
    BackofficeSubscriptionChangeOrderOverrideStatus overrideStatus 
    DateTime overrideApprovedAt "❓"
    Decimal chargeAmount 
    String asaasPaymentId "❓"
    AsaasAccount asaasAccount 
    String paymentInvoiceUrl "❓"
    DateTime canceledAt "❓"
    DateTime appliedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_subscription_change_order_events" {
    String id "🗝️"
    String changeType 
    SubscriptionLifecycleEvent eventType "❓"
    Json payload "❓"
    DateTime createdAt 
    }
  

  "backoffice_features" {
    String id "🗝️"
    String slug 
    String name 
    String description "❓"
    String productSlug "❓"
    BackofficeFeatureAccessMode accessMode 
    BackofficeFeatureAccessLevel defaultAccessLevel 
    Boolean betaEnabled 
    Boolean waitlist_enabled 
    Boolean coming_soon_enabled 
    Boolean charge_during_beta 
    Boolean inheritParentSettings 
    Boolean billedSeparately 
    Boolean isActive 
    Int sortOrder 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_feature_waitlist_entries" {
    String id "🗝️"
    String feature_id 
    String profile_id 
    String team_id "❓"
    String team_name "❓"
    String account_name "❓"
    String requester_role 
    String contact_phone "❓"
    String notes "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "backoffice_feature_access_rules" {
    String id "🗝️"
    BackofficeAccessPrincipal principal 
    BackofficeFeatureAccessLevel accessLevel 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_feature_grants" {
    String id "🗝️"
    BackofficeFeatureGrantType grantType 
    BackofficeFeatureAccessLevel accessLevel 
    BackofficeBetaTeamScope betaTeamScope 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_feature_grant_teams" {
    String id "🗝️"
    DateTime createdAt 
    }
  

  "backoffice_product_payment_rules" {
    String id "🗝️"
    BackofficePaymentMethod paymentMethod 
    BackofficeAdhesionBillingCycle billingCycle 
    Decimal price 
    Boolean canInstallment 
    Int maxInstallments 
    InstallmentSplitMode installmentSplitMode 
    Json installmentSchedule 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_lead_status_transition_field_rules" {
    String id "🗝️"
    LeadStatus targetStatus 
    BackofficeLeadTransitionFieldKey fieldKey 
    Boolean isEnabled 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_lead_status_transition_gates" {
    String id "🗝️"
    String slug 
    String name 
    BackofficeLeadTransitionGateType gateType 
    LeadStatus sourceStatus "❓"
    LeadStatus targetStatus "❓"
    Json config 
    String blockerType 
    String errorMessage "❓"
    Boolean isEnabled 
    Int sortOrder 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_crm_lead_status_transition_gates" {
    String id "🗝️"
    String slug 
    String name 
    BackofficeLeadTransitionGateType gateType 
    BackofficeLeadStatus sourceStatus "❓"
    BackofficeLeadStatus targetStatus "❓"
    Json config 
    String blockerType 
    String errorMessage "❓"
    Boolean isEnabled 
    Int sortOrder 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_radar_engagement_weights" {
    String id "🗝️"
    String eventType 
    Int weight 
    String description "❓"
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_radar_engagement_configs" {
    String id "🗝️"
    Int windowRecentDays 
    Int windowMidDays 
    Int windowOldDays 
    Float recentMultiplier 
    Float oldMultiplier 
    Int hotThreshold 
    Int warmThreshold 
    Int lukewarmThreshold 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_radar_outbox_throughput_configs" {
    String id "🗝️"
    Int batchSize 
    Int concurrency 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_form_engagement_score_rules" {
    String id "🗝️"
    Int minPercent 
    Int maxPercent 
    Float multiplier 
    String label 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_crm_lead_status_transition_field_rules" {
    String id "🗝️"
    BackofficeLeadStatus targetStatus 
    BackofficeLeadTransitionFieldKey fieldKey 
    Boolean isEnabled 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_user_subscriptions" {
    String id "🗝️"
    BackofficeSubscriptionStatus status 
    BackofficeAdhesionBillingCycle cycle "❓"
    DateTime startDate 
    DateTime endDate "❓"
    String adhesionId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_profile_subscriptions" {
    String id "🗝️"
    String asaasSubscriptionId "❓"
    String provider "❓"
    AsaasAccount asaasSubscriptionAccount 
    String asaasInstallmentId "❓"
    SubscriptionStatus subscriptionStatus "❓"
    SubscriptionPlan subscriptionPlan "❓"
    DateTime subscriptionStartDate "❓"
    DateTime subscriptionEndDate "❓"
    DateTime trialEndDate "❓"
    DateTime subscriptionNextDueDate "❓"
    String subscriptionCycle "❓"
    DateTime subscriptionLastSyncedAt "❓"
    Boolean hasPermanentSubscription 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "legacy_recurrence_cutovers" {
    String id "🗝️"
    String profile_id 
    String provider 
    String recurrence_id 
    String external_account_context 
    DateTime stopped_at "❓"
    String routed_cycle_key "❓"
    String routed_provider "❓"
    DateTime routed_at "❓"
    DateTime notified_at "❓"
    String next_check_on "❓"
    Int attempt_count 
    String last_error "❓"
    String lease_owner "❓"
    DateTime lease_expires_at "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "corretor_studio_subscription_change_logs" {
    String id "🗝️"
    String source 
    String changeType 
    SubscriptionLifecycleEvent eventType "❓"
    Json before "❓"
    Json after "❓"
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "billing_checkout_intents" {
    String id "🗝️"
    String asaasCustomerId 
    AsaasAccount asaasAccount 
    String productSlug 
    String productId "❓"
    String cycle 
    String billingType "❓"
    Decimal amount "❓"
    Json quoteSnapshot "❓"
    String quoteHash "❓"
    String externalReference 
    String tokenHash 
    String tokenPreview 
    String checkoutId "❓"
    String checkoutUrl "❓"
    String status 
    DateTime expiresAt 
    DateTime paidAt "❓"
    String subscriptionId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_subscription_state_snapshots" {
    String id "🗝️"
    String profileId 
    DateTime capturedAt 
    String schemaVersion 
    Json payload 
    }
  

  "corretor_studio_asaas_account_migrations" {
    String id "🗝️"
    String profile_id 
    String client_name 
    String client_email 
    String legacy_customer_id 
    String legacy_subscription_id "❓"
    String primary_customer_id "❓"
    String primary_subscription_id "❓"
    String primary_payment_id "❓"
    String billing_type "❓"
    String cycle "❓"
    Decimal value "❓"
    DateTime next_due_date "❓"
    Boolean notifications_disabled 
    String anomaly_notes "❓"
    AsaasAccountMigrationStatus status 
    Int attempt_count 
    String last_error "❓"
    DateTime migrated_at "❓"
    DateTime created_at 
    DateTime updated_at 
    Json quote_snapshot "❓"
    String quote_hash "❓"
    DateTime legacy_removed_at "❓"
    DateTime reauthorization_requested_at "❓"
    DateTime reauthorization_completed_at "❓"
    AsaasAccountMigrationStatus resume_status "❓"
    String failure_step "❓"
    String failure_code "❓"
    String lease_owner "❓"
    DateTime lease_expires_at "❓"
    }
  

  "corretor_studio_asaas_migration_execution_manifests" {
    String id "🗝️"
    String migration_id 
    Boolean approved 
    String approved_by 
    String value_mode 
    String inventory_hash 
    DateTime gate_run_at 
    DateTime valid_until 
    Json gate_evidence 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "corretor_studio_asaas_card_reauthorizations" {
    String id "🗝️"
    String migration_id 
    String token_hash 
    DateTime expires_at 
    DateTime used_at "❓"
    Int attempt_count 
    String last_error "❓"
    String processing_owner "❓"
    DateTime processing_expires_at "❓"
    DateTime last_attempt_at "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "corretor_studio_asaas_card_reauthorization_attempts" {
    String id "🗝️"
    String reauthorization_id 
    String master_profile_id 
    String attempt_reference 
    AsaasCardReauthorizationAttemptStatus status 
    String failure_code "❓"
    DateTime created_at 
    DateTime completed_at "❓"
    }
  

  "corretor_studio_profile_subscription_capacities" {
    String id "🗝️"
    Int includedExtraTeams 
    Int includedExtraUsers 
    Int manualAdjustmentExtraTeams 
    Int manualAdjustmentExtraUsers 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "email_team_settings" {
    String id "🗝️"
    String fromName 
    String fromEmail 
    String replyTo "❓"
    Json dispatchBlockedDates "❓"
    String dispatchTimeFrom "❓"
    String dispatchTimeTo "❓"
    String dispatchAllowedRoles 
    String templateCreateRoles 
    Boolean templateApprovalRequired 
    String templateApprovalRoles 
    Int blockedDispatchDays 
    String resendDomainId "❓"
    String resendDomainName "❓"
    String resendDomainStatus "❓"
    String resendDomainRegion "❓"
    DateTime resendDomainConnectedAt "❓"
    Boolean resendOpenTracking 
    Boolean resendClickTracking 
    Boolean resendSendingDnsVerified 
    EmailSendingHealthStatus sendingHealthStatus 
    String sendingHealthReason "❓"
    DateTime sendingHealthChangedAt "❓"
    Json sendingHealthMetrics "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_email_team_domain_events" {
    String id "🗝️"
    String type 
    DateTime occurredAt 
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_team_form_domains" {
    String id "🗝️"
    String hostname 
    TeamFormDomainStatus status 
    String vercelDomainId "❓"
    DateTime verifiedAt "❓"
    DateTime lastCheckedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_studio_domains" {
    String id "🗝️"
    String hostname 
    TeamStudioDomainStatus status 
    String vercelDomainId "❓"
    DateTime verifiedAt "❓"
    DateTime lastCheckedAt "❓"
    TeamStudioDnsAuditStatus dnsAuditStatus "❓"
    Boolean dnsMisconfigured "❓"
    String dnsReasonCode "❓"
    String dnsReason "❓"
    String recommendedCNAME "❓"
    DateTime lastDnsAuditAt "❓"
    DateTime lastDnsAttemptAt "❓"
    String lastDnsFingerprint "❓"
    String lastDnsNotifiedFingerprint "❓"
    String headScripts "❓"
    String bodyStartScripts "❓"
    String bodyEndScripts "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_landing_domains" {
    String id "🗝️"
    String hostname 
    TeamLandingDomainStatus status 
    String vercelDomainId "❓"
    DateTime verifiedAt "❓"
    DateTime lastCheckedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "email_team_senders" {
    String id "🗝️"
    String name 
    String email 
    String replyTo "❓"
    Boolean isDefault 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "email_team_variables" {
    String id "🗝️"
    String key 
    String type 
    String defaultValue "❓"
    String description "❓"
    Boolean isActive 
    EmailVariableValueSource valueSource 
    String radarFieldKey "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "profile_user_types" {
    String id "🗝️"
    String slug 
    String name 
    String description "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "profile_user_type_assignments" {
    String id "🗝️"
    DateTime accessStartsAt "❓"
    DateTime accessExpiresAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "billing_rate_limit_windows" {
    String key "🗝️"
    DateTime windowStart "🗝️"
    Int count 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "webhooks_inbound_rate_limit_windows" {
    String key "🗝️"
    DateTime windowStart "🗝️"
    Int count 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_radar_profiles" {
    String id "🗝️"
    String normalizedName 
    String displayName 
    String nameSource "❓"
    String normalizedPhone "❓"
    String displayPhone "❓"
    String primaryEmail "❓"
    String normalizedPrimaryEmail "❓"
    String primaryDocument "❓"
    String normalizedPrimaryDocument "❓"
    DateTime lastSeenAt "❓"
    Json profileData "❓"
    Int engagementScore "❓"
    String engagementBand "❓"
    String gender "❓"
    String genderSource "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_radar_identities" {
    String id "🗝️"
    RadarIdentityType type 
    String value "❓"
    String normalizedValue 
    String source 
    Boolean isPrimary 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_radar_source_links" {
    String id "🗝️"
    RadarSourceType sourceType 
    String sourceId 
    Json sourceMetadata "❓"
    DateTime firstLinkedAt 
    DateTime lastSyncedAt 
    }
  

  "corretor_studio_radar_events" {
    String id "🗝️"
    String eventType 
    String sourceType 
    String sourceId "❓"
    DateTime occurredAt 
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_radar_channel_consents" {
    String id "🗝️"
    RadarChannel channel 
    RadarConsentStatus status 
    RadarConsentReason reason "❓"
    String sourceType "❓"
    String sourceId "❓"
    DateTime updatedAt 
    DateTime createdAt 
    }
  

  "corretor_studio_radar_pixel_rate_limits" {
    String key "🗝️"
    Int count 
    DateTime resetAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_radar_segments" {
    String id "🗝️"
    String name 
    String description "❓"
    Json rulesJson 
    Boolean isSystem 
    Boolean isActive 
    SegmentSourceType sourceType 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_radar_field_definitions" {
    String id "🗝️"
    String key 
    String label 
    String valueType 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_radar_import_jobs" {
    String id "🗝️"
    String importId 
    String baseName 
    String sourceFormat 
    String storagePath 
    Json fieldMapping 
    String status 
    Int totalRows 
    Int processedRows 
    Int createdCount 
    Int enrichedCount 
    Int skippedCount 
    Int deferredCount 
    Json skippedIssues "❓"
    Json failedBatches "❓"
    Int batchSize 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_channels" {
    String id "🗝️"
    String displayName 
    String avatarUrl "❓"
    String avatarStoragePath "❓"
    String aboutText "❓"
    String phoneNumber "❓"
    String phoneNumberCountry "❓"
    String phoneNumberE164 "❓"
    DateTime lastProfileSyncAt "❓"
    BackofficeBotChannelType channelType 
    BackofficeBotChannelStatus status 
    Json providerConfig "❓"
    String webhookSecret 
    String n8nInboundUrl "❓"
    String n8nOutboundSecret 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_auth_challenges" {
    String id "🗝️"
    BackofficeBotAuthChallengeSource source 
    String normalizedPhone "❓"
    String emailRequested "❓"
    String codeHash 
    BackofficeBotAuthChallengeStatus status 
    Int attemptCount 
    DateTime expiresAt 
    DateTime verifiedAt "❓"
    Json ipMetadata "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_user_links" {
    String id "🗝️"
    String normalizedPhone 
    DateTime linkedAt 
    BackofficeBotUserLinkSource linkedBy 
    Boolean isActive 
    DateTime lastInteractionAt "❓"
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_sessions" {
    String id "🗝️"
    String currentLeadId "❓"
    String flowId "❓"
    String flowStep "❓"
    Json flowStack 
    DateTime expiresAt 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_messages" {
    String id "🗝️"
    BackofficeBotMessageDirection direction 
    String channelMessageId "❓"
    String flowId "❓"
    String errorCode "❓"
    Json payload 
    DateTime createdAt 
    }
  

  "backoffice_bot_notification_preferences" {
    String id "🗝️"
    String type 
    Boolean enabled 
    Json quietHours "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_event_outbox" {
    String id "🗝️"
    String eventType 
    Json payload 
    BackofficeBotEventOutboxStatus status 
    String idempotencyKey 
    Int attemptCount 
    DateTime nextAttemptAt "❓"
    String lastError "❓"
    DateTime createdAt 
    DateTime sentAt "❓"
    }
  

  "backoffice_bot_outbound_delivery" {
    String id "🗝️"
    String idempotencyKey 
    BackofficeBotOutboundDeliveryStatus status 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_ai_configurations" {
    Boolean id "🗝️"
    Boolean enabled 
    Boolean shadowMode 
    Int rolloutPercentage 
    BackofficeBotAiProvider primaryProvider 
    String primaryModel 
    String fallbackModel "❓"
    Float confidenceThreshold 
    Int dailyUserLimit 
    Int dailyGlobalLimit 
    Int timeoutMs 
    Int circuitBreakerFailureThreshold 
    Int circuitBreakerResetSeconds 
    Int retentionDays 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_ai_interactions" {
    String id "🗝️"
    String sessionId "❓"
    String teamIdSnapshot "❓"
    BackofficeBotAiCapability capability 
    BackofficeBotAiInteractionStatus status 
    String intent "❓"
    Float confidence "❓"
    String promptKey "❓"
    String promptVersion 
    Boolean isShadow 
    Boolean usedFallback 
    String inputHash "❓"
    String outputHash "❓"
    String errorCode "❓"
    Int latencyMs "❓"
    DateTime createdAt 
    }
  

  "backoffice_bot_ai_attempts" {
    String id "🗝️"
    Int sequence 
    BackofficeBotAiProvider provider 
    String model 
    BackofficeBotAiCapability capability 
    BackofficeBotAiAttemptStatus status 
    Int inputTokens "❓"
    Int outputTokens "❓"
    Int totalTokens "❓"
    Float estimatedCostUsd "❓"
    Int latencyMs "❓"
    Int httpStatus "❓"
    String errorCode "❓"
    String providerRequestId "❓"
    String requestSchemaVersion "❓"
    String responseSchemaVersion "❓"
    DateTime createdAt 
    }
  

  "backoffice_bot_ai_proposals" {
    String id "🗝️"
    String teamIdSnapshot "❓"
    String action 
    String paramsSummary 
    String paramsCiphertext 
    String encryptionKeyVersion 
    String confirmationMessage "❓"
    BackofficeBotAiActionProposalStatus status 
    String idempotencyKey 
    DateTime expiresAt 
    DateTime confirmedAt "❓"
    DateTime executedAt "❓"
    String resultCode "❓"
    DateTime createdAt 
    }
  

  "backoffice_bot_ai_feedback" {
    String id "🗝️"
    BackofficeBotAiFeedbackType type 
    String correctedIntent "❓"
    String origin 
    DateTime createdAt 
    }
  

  "backoffice_bot_ai_daily_usage" {
    DateTime day "🗝️"
    BackofficeBotAiProvider provider "🗝️"
    String model "🗝️"
    BackofficeBotAiCapability capability "🗝️"
    Int requests 
    Int successes 
    Int failures 
    Int fallbacks 
    BigInt inputTokens 
    BigInt outputTokens 
    Float estimatedCostUsd 
    Int uniqueUsers 
    Int latencyP50Ms "❓"
    Int latencyP95Ms "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "asaas_webhook_events" {
    String id "🗝️"
    String eventType "❓"
    Json payload 
    AsaasWebhookEventStatus status 
    AsaasAccount account 
    String errorMessage "❓"
    Int attemptCount 
    DateTime nextAttemptAt 
    String failureReason "❓"
    DateTime receivedAt 
    DateTime processedAt "❓"
    DateTime updatedAt 
    }
  

  "payment_provider_event_dedupe" {
    String id "🗝️"
    String dedupe_key 
    String provider_key 
    String environment 
    String external_account_context 
    String event_id 
    String payload_hash 
    DateTime tombstone_until 
    DateTime created_at 
    }
  

  "payment_provider_event_inbox" {
    String id "🗝️"
    String dedupe_key 
    String provider_key 
    String environment 
    String external_account_context 
    String event_id 
    String payload_hash 
    String raw_payload 
    Json payload 
    String normalized_event "❓"
    String claim_token 
    PaymentProviderEventInboxStatus status 
    Int attempt_count 
    String error_message "❓"
    DateTime received_at 
    DateTime processed_at "❓"
    DateTime tombstone_until "❓"
    DateTime updated_at 
    }
  

  "payment_provider_event_outbox" {
    String id "🗝️"
    String inbox_id 
    String event_type 
    String raw_payload 
    Json payload 
    PaymentProviderEventOutboxStatus status 
    Int attempt_count 
    DateTime next_attempt_at 
    DateTime leased_until "❓"
    DateTime terminal_at "❓"
    String error_message "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "payment_provider_configs" {
    String id "🗝️"
    PaymentProviderKey provider_key 
    PaymentProviderEnvironment environment 
    Boolean enabled 
    Boolean is_default 
    String external_account_context 
    PaymentProviderRolloutState rollout_state 
    Boolean kill_switch 
    Boolean card_enabled 
    Int config_revision 
    PaymentProviderHealthStatus health_status 
    DateTime last_health_check_at "❓"
    String last_error_code "❓"
    String last_error_message "❓"
    String public_key_fingerprint "❓"
    String public_key "❓"
    Json variables 
    String display_name "❓"
    String logo_url "❓"
    String logo_alt_text "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "payment_provider_credentials" {
    String id "🗝️"
    String config_id 
    String key 
    String value_ciphertext 
    String key_id 
    String last4 "❓"
    String fingerprint 
    String updated_by "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "payment_provider_identities" {
    String id "🗝️"
    PaymentProviderKey provider_key 
    PaymentProviderEnvironment environment 
    String external_account_context 
    String external_id 
    PaymentProviderIdentityType identity_type 
    String owner_type 
    String owner_id 
    String tenant_id 
    PaymentProviderRoute route 
    String route_version 
    Int binding_revision 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "payment_provider_migration_gates" {
    String id "🗝️"
    PaymentProviderRoute source_route 
    PaymentProviderRoute target_route 
    String version 
    PaymentProviderEnvironment environment 
    String external_account_context 
    String authorized_by_profile_id 
    PaymentProviderMigrationGateStatus status 
    DateTime expires_at 
    DateTime activated_at "❓"
    DateTime revoked_at "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "payment_provider_sessions" {
    String id "🗝️"
    String tenant_id 
    String owner_type 
    String owner_id 
    String idempotency_key 
    PaymentProviderEnvironment environment 
    PaymentProviderKey provider_key 
    String external_account_context 
    PaymentProviderRoute route 
    String route_version 
    PaymentProviderSessionStatus status 
    String lease_token "❓"
    DateTime lease_until "❓"
    Int fence_version 
    DateTime expires_at 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "payment_provider_attempts" {
    String id "🗝️"
    String session_id 
    Int attempt_number 
    String idempotency_key 
    String request_fingerprint 
    PaymentProviderKey provider_key 
    PaymentProviderEnvironment environment 
    String external_account_context 
    PaymentProviderAttemptStatus status 
    String external_id "❓"
    String reconciliation_reference "❓"
    String lease_token "❓"
    DateTime lease_until "❓"
    Int fence_version 
    String unknown_reason "❓"
    String last_event_claim_token "❓"
    Json payment_instructions "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "backoffice_bot_host_settings" {
    String id "🗝️"
    String agentBaseUrl "❓"
    String agentTokenHash "❓"
    String n8nEnvEncrypted "❓"
    String evolutionEnvEncrypted "❓"
    String desiredHostVersion "❓"
    String appliedHostVersion "❓"
    DateTime lastAppliedAt "❓"
    BackofficeBotHostApplyStatus lastApplyStatus 
    String lastApplyError "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_bot_host_ops_jobs" {
    String id "🗝️"
    BackofficeBotHostOpsJobType type 
    BackofficeBotHostOpsJobStatus status 
    Json payload "❓"
    Json result "❓"
    String errorMessage "❓"
    DateTime startedAt "❓"
    DateTime finishedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_settings" {
    String id "🗝️"
    Boolean approvalRequired 
    UserRole approverRoles 
    String defaultBackgroundColor 
    String defaultTextColor 
    String defaultLineColor 
    String defaultAccentColor 
    String defaultButtonTextColor 
    String defaultInputBackgroundColor 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_rate_limits" {
    String key "🗝️"
    Int count 
    DateTime resetAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_forms" {
    String id "🗝️"
    String name 
    String description "❓"
    String publicId 
    PublicFormStatus status 
    PublicFormApprovalStatus approvalStatus 
    String coverTitle "❓"
    String coverDescription "❓"
    String coverBadge "❓"
    Json coverHighlights "❓"
    String ctaLabel 
    String successTitle 
    String successDescription "❓"
    Json successActions "❓"
    Json thankYouPages "❓"
    String defaultThankYouPageId "❓"
    Boolean useDefaultTheme 
    String backgroundColor "❓"
    String textColor "❓"
    String lineColor "❓"
    String accentColor "❓"
    String buttonTextColor "❓"
    String inputBackgroundColor "❓"
    Boolean schedulingEnabled 
    Int meetingDurationMinutes 
    String schedulingMessage "❓"
    String formKind 
    Boolean emailCampaignTrackingEnabled 
    Boolean leadCaptureDisabled 
    String reviewComment "❓"
    DateTime reviewedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_landing_pages" {
    String id "🗝️"
    String publicId 
    String name 
    LandingPageStatus status 
    String templateSlug 
    Json content 
    Json offer 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_landing_page_publications" {
    String id "🗝️"
    Int version 
    Json snapshot 
    DateTime publishedAt 
    DateTime endedAt "❓"
    }
  

  "corretor_studio_landing_analytics_events" {
    String id "🗝️"
    String formId "❓"
    String eventId 
    String eventType 
    Int schemaVersion 
    String templateSlug 
    String visitorSessionId 
    String campaignId "❓"
    String emailLogId "❓"
    Json attribution 
    Json metadata 
    String ipHash "❓"
    String userAgent "❓"
    String referrer "❓"
    DateTime occurredAt 
    DateTime createdAt 
    }
  

  "corretor_studio_public_form_eligible_closers" {
    String id "🗝️"
    DateTime createdAt 
    }
  

  "corretor_studio_public_form_questions" {
    String id "🗝️"
    PublicFormQuestionType type 
    String title 
    String description "❓"
    String placeholder "❓"
    Boolean required 
    Int scoreWeight 
    Int position 
    Json config 
    PublicFormMappingTarget mappingTarget "❓"
    String mappingKey "❓"
    DateTime createdAt 
    DateTime updatedAt 
    DateTime deletedAt "❓"
    }
  

  "corretor_studio_public_form_options" {
    String id "🗝️"
    String label 
    String value 
    Int position 
    Int score 
    String scorePolarity 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_rules" {
    String id "🗝️"
    String targetThankYouPageId "❓"
    PublicFormRuleOperator operator 
    Json comparisonValue "❓"
    PublicFormRuleAction action 
    PublicFormRuleAction elseAction 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_score_bands" {
    String id "🗝️"
    String label 
    String summary "❓"
    Int minScore 
    Int maxScore 
    Int position 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_publications" {
    String id "🗝️"
    Int version 
    Json snapshot 
    DateTime publishedAt 
    DateTime endedAt "❓"
    }
  

  "corretor_studio_public_form_submissions" {
    String id "🗝️"
    String requestKey 
    String eventId "❓"
    String visitorSessionId "❓"
    PublicFormCompletionStatus completionStatus 
    PublicFormSubmissionStatus status 
    Int score 
    String scoreBandLabel "❓"
    Json origin "❓"
    String errorMessage "❓"
    DateTime submittedAt "❓"
    DateTime submitRequestedAt "❓"
    DateTime leadSyncClaimedAt "❓"
    DateTime dispatchAcceptedAt "❓"
    Int dispatchAttemptCount 
    DateTime nextDispatchAt "❓"
    String lastDispatchError "❓"
    String thankYouPageId "❓"
    DateTime scheduledMeetingStartsAt "❓"
    String meeting_slot_reservation_id "❓"
    String scheduled_closer_id "❓"
    Int scheduled_duration_minutes "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_meeting_slot_reservations" {
    String id "🗝️"
    String closerId 
    DateTime startsAt 
    DateTime endsAt 
    Int durationMinutes 
    TeamMeetingSlotReservationSource source 
    TeamMeetingSlotReservationState state 
    String googleEventId "❓"
    String googleCalendarId "❓"
    Int recovery_attempts 
    String last_recovery_error "❓"
    DateTime consumedAt "❓"
    DateTime releasedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_answers" {
    String id "🗝️"
    Json value 
    Json questionSnapshot 
    String sourceEventId "❓"
    DateTime answeredAt "❓"
    String mappingKey "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_public_form_metric_events" {
    String id "🗝️"
    Json questionSnapshot "❓"
    String visitorSessionId 
    PublicFormMetricType eventType 
    String eventKey 
    String eventId "❓"
    Int schemaVersion "❓"
    DateTime occurredAt "❓"
    Json origin "❓"
    DateTime createdAt 
    }
  

  "corretor_studio_public_form_journey_sessions" {
    String id "🗝️"
    String visitorSessionId 
    PublicFormJourneyState state 
    DateTime startedAt 
    DateTime lastActivityAt 
    String currentPageId "❓"
    Int currentPageIndex "❓"
    DateTime lastExitIntentAt "❓"
    DateTime lastAbandonedAt "❓"
    DateTime lastResumedAt "❓"
    Int abandonmentCount 
    DateTime submittedAt "❓"
    DateTime completedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_lead_extractions" {
    String id "🗝️"
    Json filters 
    Int totalCount 
    BackofficeLeadExtractionStatus status 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_lead_extraction_results" {
    String id "🗝️"
    String taxId 
    String name 
    String tradeName "❓"
    String email "❓"
    String phone "❓"
    String phoneCountry "❓"
    String phoneE164 "❓"
    String city "❓"
    String state "❓"
    String cnae "❓"
    String cnaeName "❓"
    BackofficeCompanyType type "❓"
    Json raw "❓"
    DateTime createdAt 
    }
  

  "short_links" {
    String id "🗝️"
    String code 
    String targetUrl 
    DateTime expiresAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_cnaes" {
    Int id "🗝️"
    String code 
    String name 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_public_form_templates" {
    String id "🗝️"
    String slug 
    String name 
    String description "❓"
    String formKind 
    Json draft 
    Int sortOrder 
    Boolean isActive 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_tags" {
    String id "🗝️"
    String name 
    String color 
    Int sortOrder 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_tag_assignments" {
    String id "🗝️"
    DateTime createdAt 
    }
  

  "corretor_studio_lead_document_requests" {
    String id "🗝️"
    String teamId 
    String publicToken 
    String message "❓"
    LeadDocumentRequestStatus status 
    DateTime lastEmailSentAt "❓"
    DateTime expiresAt 
    DateTime completedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_lead_document_request_items" {
    String id "🗝️"
    String name 
    String description "❓"
    Boolean isRequired 
    DateTime uploadedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "backoffice_coupons" {
    String id "🗝️"
    String code 
    BackofficeCouponDiscountType discountType 
    Decimal discountValue 
    Boolean isActive 
    DateTime validFrom "❓"
    DateTime validUntil "❓"
    Int maxUses "❓"
    Int usesCount 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "corretor_studio_team_deletion_export_jobs" {
    String id "🗝️"
    String teamId 
    String teamName 
    String requesterProfileId 
    String requesterEmail 
    String requesterName 
    String billingOwnerId 
    String status 
    Int attempts 
    DateTime lockedAt "❓"
    String filePath "❓"
    Int fileSizeBytes "❓"
    DateTime expiresAt "❓"
    Json counts "❓"
    String lastError "❓"
    Int downloadCount 
    DateTime lastDownloadedAt "❓"
    String lastDownloadedBy "❓"
    DateTime createdAt 
    DateTime updatedAt 
    DateTime completedAt "❓"
    DateTime purgedAt "❓"
    }
  

  "backoffice_event_notifier_configs" {
    String id "🗝️"
    String event_key 
    String name 
    Boolean is_enabled 
    String webhook_url "❓"
    String signing_secret_cipher "❓"
    String signing_secret_preview "❓"
    String body_template 
    String updated_by_backoffice_user_id "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "backoffice_event_notifier_deliveries" {
    String id "🗝️"
    String config_id "❓"
    String config_name "❓"
    String event_key 
    String idempotency_key 
    String sale_origin 
    BackofficeEventNotifierDeliveryStatus status 
    String target_url 
    Json payload 
    Int attempt_count 
    Int last_status_code "❓"
    String last_response_body "❓"
    String last_error "❓"
    DateTime next_attempt_at "❓"
    DateTime sent_at "❓"
    DateTime created_at 
    DateTime updated_at 
    }
  

  "team_whatsapp_connections" {
    String id "🗝️"
    String sessionId 
    String webhookToken 
    WhatsAppStudioConnectionStatus status 
    Boolean isEnabled 
    String phoneNumber "❓"
    String phoneNumberCountry "❓"
    String phoneNumberE164 "❓"
    String displayName "❓"
    String qrCode "❓"
    String qrCodeImage "❓"
    DateTime connectedAt "❓"
    String disconnectedReason "❓"
    String createdByProfileId 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "whatsapp_studio_conversations" {
    String id "🗝️"
    String contactPhone 
    String contactJid "❓"
    String contactName "❓"
    String contactAvatarUrl "❓"
    String lastMessagePreview "❓"
    DateTime lastMessageAt "❓"
    Int unreadCount 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "whatsapp_studio_conversation_leads" {
    DateTime createdAt 
    }
  

  "whatsapp_studio_messages" {
    String id "🗝️"
    String externalMessageId "❓"
    WhatsAppStudioMessageDirection direction 
    WhatsAppStudioMessageType type 
    String content "❓"
    String mediaUrl "❓"
    String mediaMimeType "❓"
    String mediaFileName "❓"
    String transcription "❓"
    WhatsAppStudioTranscriptionStatus transcriptionStatus "❓"
    String transcriptionError "❓"
    DateTime transcribedAt "❓"
    Int transcriptionAttempts 
    WhatsAppStudioMessageStatus status 
    DateTime editedAt "❓"
    DateTime deletedAt "❓"
    DateTime deliveredAt "❓"
    DateTime readAt "❓"
    String quotedExternalMessageId "❓"
    DateTime timestamp 
    DateTime createdAt 
    }
  

  "backoffice_whatsapp_studio_configs" {
    String id "🗝️"
    String key 
    String apiKey "❓"
    String baseUrl 
    String webhookSecret "❓"
    String webhookSecretPrevious "❓"
    Boolean audioRecordingEnabled 
    String audioRecordingTeamIds 
    Boolean audioTranscriptionEnabled 
    String audioTranscriptionTeamIds 
    String audioTranscriptionUserIds 
    String whisperBaseUrl "❓"
    String whisperApiKey "❓"
    String whisperModel "❓"
    String whisperEffort "❓"
    Int whisperTimeoutMs "❓"
    String updatedByProfileId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "studio_meet_rooms" {
    String id "🗝️"
    String code 
    String title 
    StudioMeetRoomStatus status 
    DateTime startsAt 
    DateTime endsAt 
    Int durationMinutes 
    Int extendedMinutes 
    Int maxParticipants 
    DateTime endedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "studio_meet_moderation_logs" {
    String id "🗝️"
    String targetIdentity 
    StudioMeetModerationAction action 
    DateTime createdAt 
    }
  

  "backoffice_studio_meet_configs" {
    String id "🗝️"
    String key 
    String livekitUrl "❓"
    String apiKey "❓"
    String apiSecret "❓"
    String updatedByProfileId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "studio_meet_quality_samples" {
    String id "🗝️"
    String participantIdentity 
    Int resolutionHeight "❓"
    Float fps "❓"
    Int bitrateKbps "❓"
    Float packetLossPercent "❓"
    Int rttMs "❓"
    String qualityLimitationReason "❓"
    DateTime createdAt 
    }
  

  "dialer_provider_accounts" {
    String id "🗝️"
    String providerKey 
    String accountLabel 
    String subdomain 
    String sipDomain 
    String sipWssUrl "❓"
    String encryptedMasterToken 
    String encryptionKeyId 
    String webhookSecretHash "❓"
    Boolean isActive 
    Int maxSeats 
    Int maxCampaigns 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_license_seats" {
    String id "🗝️"
    Int externalAgentId 
    String telephonyId "❓"
    String extensionNumber "❓"
    String encryptedExtensionPassword "❓"
    String encryptionKeyId 
    DialerLicenseSeatStatus status 
    DateTime assignedAt "❓"
    DateTime revokedAt "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_team_configs" {
    String id "🗝️"
    Int externalTeamId 
    String encryptedSupervisorToken 
    String encryptedAgentServiceToken 
    String encryptionKeyId 
    Int externalCampaignIds 
    String displayName "❓"
    Boolean isEnabled 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_radar_rule_sets" {
    String id "🗝️"
    Json rulesJson 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_call_monitorings" {
    String id "🗝️"
    String externalCallSid 
    Json criteriaScoresJson 
    Decimal overallScore 
    String strengthNote "❓"
    String improvementNote "❓"
    String agreedAction "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_audit_logs" {
    String id "🗝️"
    String action 
    Json metadata "❓"
    DateTime createdAt 
    }
  

  "dialer_call_logs" {
    String id "🗝️"
    String externalCallId "❓"
    String externalCallSid 
    Int externalCampaignId "❓"
    Int externalAgentId "❓"
    String phone 
    DialerCallDirection direction 
    String status 
    Int qualificationId "❓"
    String qualificationName "❓"
    Boolean isDmc 
    Boolean isConversion 
    Int speakingSeconds 
    DateTime startedAt 
    DateTime endedAt "❓"
    String leadActivityId "❓"
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_daily_agent_snapshots" {
    String id "🗝️"
    Int externalAgentId 
    DateTime snapshotDate 
    Int loggedSeconds 
    Int speakingSeconds 
    Int idleSeconds 
    Int acwSeconds 
    Int breakSeconds 
    Int totalCalls 
    Int connectedCalls 
    Int dmcCount 
    Int conversionCount 
    DateTime createdAt 
    DateTime updatedAt 
    }
  

  "dialer_rate_limit_windows" {
    String key "🗝️"
    DateTime windowStart "🗝️"
    Int count 
    DateTime createdAt 
    DateTime updatedAt 
    }
  
    "corretor_studio_profiles" |o--|| "UserRole" : "enum:role"
    "corretor_studio_profiles" |o--}o "UserFunction" : "enum:functions"
    "corretor_studio_profiles" |o--|| "AsaasAccount" : "enum:asaasCustomerAccount"
    "corretor_studio_profiles" |o--|o "SubscriptionStatus" : "enum:subscriptionStatus"
    "corretor_studio_profiles" |o--|o "SubscriptionPlan" : "enum:subscriptionPlan"
    "corretor_studio_profiles" |o--|| "AsaasAccount" : "enum:asaasSubscriptionAccount"
    "corretor_studio_profiles" |o--|o corretor_studio_profiles : "manager"
    "corretor_studio_profiles" |o--|o corretor_studio_profiles : "sponsorMaster"
    "corretor_studio_profiles" }o--|o google_oauth_connections : "googleConnection"
    "corretor_studio_profiles" |o--|o corretor_studio_profiles : "deletedByProfile"
    "password_reset_flows" |o--|| "PasswordResetFlowStatus" : "enum:status"
    "password_reset_flows" }o--|o corretor_studio_profiles : "profile"
    "password_reset_events" |o--|| "PasswordResetEventType" : "enum:type"
    "password_reset_events" }o--|| password_reset_flows : "flow"
    "corretor_studio_health_plan_options" }o--|o corretor_studio_profiles : "creator"
    "corretor_studio_health_plan_tables" }o--|| corretor_studio_health_plan_operators : "operator"
    "corretor_studio_health_plan_network_entries" |o--|| "HealthPlanNetworkKind" : "enum:kind"
    "corretor_studio_health_plan_network_entries" }o--|| corretor_studio_health_plan_providers : "provider"
    "corretor_studio_plan_quotes" |o--|| "PlanQuoteSource" : "enum:source"
    "corretor_studio_plan_quotes" }o--|| corretor_studio_teams : "team"
    "corretor_studio_plan_quotes" }o--|| corretor_studio_profiles : "owner"
    "corretor_studio_plan_quotes" }o--|o corretor_studio_leads : "lead"
    "corretor_studio_plan_quote_shares" }o--|| corretor_studio_plan_quotes : "quote"
    "backoffice_users" |o--|| corretor_studio_profiles : "profile"
    "backoffice_users" }o--|o corretor_studio_profiles : "creator"
    "backoffice_users" }o--|o google_oauth_connections : "googleConnection"
    "backoffice_users" }o--|o corretor_studio_profiles : "linkedCorretorStudioProfile"
    "backoffice_deletion_requests" |o--|| "BackofficeDeletionRequestType" : "enum:type"
    "backoffice_deletion_requests" |o--|| "BackofficeDeletionRequestStatus" : "enum:status"
    "backoffice_deletion_requests" }o--|| corretor_studio_profiles : "requestedBy"
    "backoffice_deletion_approvals" |o--|| "BackofficeDeletionApprovalDecision" : "enum:decision"
    "backoffice_deletion_approvals" }o--|| backoffice_deletion_requests : "request"
    "backoffice_deletion_approvals" }o--|| corretor_studio_profiles : "approver"
    "backoffice_deletion_audit_logs" |o--|| "BackofficeDeletionEntityType" : "enum:entityType"
    "backoffice_deletion_audit_logs" }o--|o corretor_studio_profiles : "actor"
    "backoffice_deletion_audit_logs" }o--|o backoffice_deletion_requests : "request"
    "backoffice_database_backups" |o--|| "BackofficeDatabaseBackupStatus" : "enum:status"
    "backoffice_database_backups" |o--|| "BackofficeDatabaseBackupSource" : "enum:source"
    "backoffice_banned_users" |o--|| "BackofficeBanStatus" : "enum:status"
    "backoffice_banned_users" |o--|| "BackofficeBanScope" : "enum:scope"
    "backoffice_banned_users" }o--|| corretor_studio_profiles : "profile"
    "backoffice_banned_users" }o--|| corretor_studio_profiles : "bannedByProfile"
    "backoffice_banned_users" }o--|o corretor_studio_profiles : "liftedByProfile"
    "backoffice_authorized_sponsors" |o--|| corretor_studio_profiles : "profile"
    "backoffice_authorized_sponsors" }o--|o corretor_studio_profiles : "grantedBy"
    "backoffice_authorized_sponsors" }o--|o corretor_studio_profiles : "revokedBy"
    "billing_access_graces" }o--|| corretor_studio_teams : "team"
    "invoice_external_payments" |o--|| "AsaasAccount" : "enum:asaas_account"
    "invoice_external_payments" }o--|| corretor_studio_profiles : "profile"
    "backoffice_operational_access_grants" |o--|| "BackofficeOperationalCapability" : "enum:capability"
    "backoffice_operational_access_grants" }o--|o corretor_studio_profiles : "profile"
    "backoffice_operational_access_grants" }o--|o corretor_studio_teams : "team"
    "backoffice_operational_access_grants" }o--|o corretor_studio_profiles : "grantedBy"
    "backoffice_operational_access_grants" }o--|o corretor_studio_profiles : "revokedBy"
    "backoffice_team_email_limit_grants" |o--|| corretor_studio_teams : "team"
    "backoffice_team_email_limit_grants" }o--|| corretor_studio_profiles : "grantedBy"
    "backoffice_team_email_limit_grants" }o--|o corretor_studio_profiles : "revokedBy"
    "google_oauth_connections" }o--|o corretor_studio_profiles : "ownerProfile"
    "backoffice_clients" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "backoffice_clients" }o--|o corretor_studio_profiles : "creator"
    "backoffice_payments" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "backoffice_payments" }o--|| backoffice_clients : "client"
    "backoffice_payments" }o--|o corretor_studio_profiles : "creator"
    "backoffice_contracts" }o--|o backoffice_clients : "client"
    "backoffice_contracts" }o--|| corretor_studio_profiles : "creator"
    "backoffice_contract_versions" }o--|| backoffice_contracts : "contract"
    "backoffice_contract_versions" }o--|| corretor_studio_profiles : "importedBy"
    "backoffice_contract_versions" }o--|o corretor_studio_profiles : "shareGeneratedBy"
    "backoffice_leads" |o--|| "BackofficeLeadStatus" : "enum:status"
    "backoffice_leads" |o--|| "BackofficeLeadOrigin" : "enum:origin"
    "backoffice_leads" }o--|o corretor_studio_profiles : "creator"
    "backoffice_leads" }o--|o corretor_studio_profiles : "deletedBy"
    "backoffice_leads" |o--|o backoffice_webhook_events : "sourceWebhookEvent"
    "backoffice_leads" }o--|o backoffice_users : "sdrBackofficeUser"
    "backoffice_leads" }o--|o backoffice_users : "closerBackofficeUser"
    "backoffice_lead_offers" }o--|| backoffice_leads : "lead"
    "backoffice_lead_offers" }o--|o corretor_studio_profiles : "shareGeneratedBy"
    "backoffice_proposals" |o--|| "BackofficeProposalStatus" : "enum:status"
    "backoffice_proposals" }o--|o backoffice_leads : "lead"
    "backoffice_proposals" }o--|| backoffice_products : "product"
    "backoffice_proposals" }o--|o corretor_studio_profiles : "createdBy"
    "backoffice_adhesions" |o--|| "BackofficeAdhesionPlan" : "enum:plan"
    "backoffice_adhesions" |o--|| "BackofficeAdhesionBillingCycle" : "enum:cycle"
    "backoffice_adhesions" |o--|| "BackofficeAdhesionStatus" : "enum:status"
    "backoffice_adhesions" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "backoffice_adhesions" |o--|o "BackofficeCouponDiscountType" : "enum:couponDiscountType"
    "backoffice_adhesions" |o--|| backoffice_leads : "lead"
    "backoffice_adhesions" }o--|o backoffice_products : "product"
    "backoffice_adhesions" }o--|o backoffice_users : "sdrBackofficeUser"
    "backoffice_adhesions" }o--|o backoffice_users : "closerBackofficeUser"
    "backoffice_adhesions" }o--|o backoffice_users : "createdByBackofficeUser"
    "backoffice_adhesions" }o--|o corretor_studio_profiles : "sponsorMaster"
    "backoffice_adhesions" }o--|o corretor_studio_profiles : "discountApprovedBy"
    "backoffice_adhesions" }o--|o backoffice_coupons : "coupon"
    "backoffice_adhesion_payments" }o--|| backoffice_adhesions : "adhesion"
    "backoffice_leads_schedule" |o--|o "BackofficeInviteDispatchStatus" : "enum:inviteDispatchStatus"
    "backoffice_leads_schedule" }o--|| backoffice_leads : "lead"
    "backoffice_leads_schedule" }o--|o backoffice_users : "closer"
    "backoffice_email_dispatches" |o--|| "BackofficeEmailRecipientKind" : "enum:recipientKind"
    "backoffice_email_dispatches" |o--|| "BackofficeEmailDispatchProvider" : "enum:provider"
    "backoffice_email_dispatches" |o--|| "BackofficeEmailDispatchCategory" : "enum:category"
    "backoffice_email_dispatches" |o--|| "BackofficeEmailDispatchStatus" : "enum:status"
    "backoffice_email_dispatches" }o--|| corretor_studio_profiles : "profile"
    "backoffice_email_dispatch_events" |o--|| "BackofficeEmailDispatchEventType" : "enum:type"
    "backoffice_email_dispatch_events" }o--|| backoffice_email_dispatches : "dispatch"
    "backoffice_webhook_events" |o--|| "BackofficeWebhookSource" : "enum:source"
    "backoffice_webhook_events" |o--|| "BackofficeWebhookEventStatus" : "enum:status"
    "backoffice_webhook_tokens" |o--|| "BackofficeWebhookSource" : "enum:source"
    "backoffice_webhook_tokens" |o--|| "BackofficeWebhookTokenStatus" : "enum:status"
    "backoffice_webhook_tokens" |o--|| "BackofficeWebhookTokenExpiryMode" : "enum:expiryMode"
    "backoffice_webhook_tokens" }o--|| backoffice_users : "generatedBy"
    "backoffice_webhook_request_logs" |o--|| "BackofficeWebhookSource" : "enum:source"
    "backoffice_cron_executions" |o--|| "BackofficeCronStatus" : "enum:status"
    "backoffice_email_contact_lists" }o--|o backoffice_users : "createdBy"
    "backoffice_email_contacts" }o--|| backoffice_email_contact_lists : "list"
    "backoffice_email_contacts" }o--|o backoffice_leads : "lead"
    "backoffice_email_import_jobs" |o--|| "BackofficeEmailImportSourceFormat" : "enum:sourceFormat"
    "backoffice_email_import_jobs" |o--|| "BackofficeEmailImportJobStatus" : "enum:status"
    "backoffice_email_import_jobs" }o--|| backoffice_email_contact_lists : "list"
    "backoffice_email_import_jobs" }o--|| backoffice_users : "createdBy"
    "backoffice_email_campaigns" |o--|| "BackofficeEmailCampaignType" : "enum:type"
    "backoffice_email_campaigns" |o--|| "BackofficeEmailCampaignStatus" : "enum:status"
    "backoffice_email_campaigns" }o--|| backoffice_email_contact_lists : "contactList"
    "backoffice_email_campaigns" }o--|o backoffice_users : "createdBy"
    "backoffice_email_campaign_dispatches" |o--|| "BackofficeEmailCampaignDispatchStatus" : "enum:status"
    "backoffice_email_campaign_dispatches" }o--|| backoffice_email_campaigns : "campaign"
    "backoffice_email_logs" |o--|| "BackofficeEmailLogStatus" : "enum:status"
    "backoffice_email_logs" }o--|| backoffice_email_campaigns : "campaign"
    "backoffice_email_logs" }o--|| backoffice_email_campaign_dispatches : "dispatch"
    "backoffice_email_logs" }o--|| backoffice_email_contacts : "contact"
    "backoffice_email_events" |o--|| "BackofficeEmailEventType" : "enum:type"
    "backoffice_email_events" }o--|| backoffice_email_logs : "log"
    "backoffice_email_orphan_events" |o--|| "BackofficeEmailOrphanEventStatus" : "enum:status"
    "corretor_studio_leads" |o--|o "LeadStatus" : "enum:status"
    "corretor_studio_leads" |o--|o "MeetingHeald" : "enum:meetingHeald"
    "corretor_studio_leads" |o--|o "LeadStatus" : "enum:followUpSourceStatus"
    "corretor_studio_leads" |o--|o "LeadOriginChannel" : "enum:originChannel"
    "corretor_studio_leads" }o--|| corretor_studio_profiles : "manager"
    "corretor_studio_leads" }o--|o corretor_studio_teams : "team"
    "corretor_studio_leads" }o--|o corretor_studio_profiles : "assignee"
    "corretor_studio_leads" }o--|o corretor_studio_profiles : "closer"
    "corretor_studio_leads" }o--|o corretor_studio_profiles : "creator"
    "corretor_studio_leads" }o--|o corretor_studio_profiles : "updater"
    "corretor_studio_leads" }o--|o corretor_studio_profiles : "deletedBy"
    "corretor_studio_leads" |o--|o corretor_studio_leads : "referrerLead"
    "corretor_studio_lead_activities" |o--|| "ActivityType" : "enum:type"
    "corretor_studio_lead_activities" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_activities" }o--|o corretor_studio_profiles : "author"
    "corretor_studio_lead_activity_reactions" }o--|| corretor_studio_lead_activities : "activity"
    "corretor_studio_lead_activity_reactions" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_lead_deletion_guards" |o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_deletion_bursts" }o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_deletion_alert_deliveries" |o--|| "LeadDeletionAlertStatus" : "enum:status"
    "corretor_studio_lead_deletion_alert_deliveries" }o--|| corretor_studio_lead_deletion_bursts : "burst"
    "corretor_studio_lead_deletion_alert_deliveries" }o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_deletion_alert_deliveries" }o--|o corretor_studio_profiles : "recipient"
    "google_connection_events" |o--|| "GoogleConnectionEventType" : "enum:eventType"
    "google_connection_events" |o--|| "GoogleConnectionFlow" : "enum:flow"
    "google_connection_events" }o--|o corretor_studio_profiles : "profile"
    "corretor_studio_audit_logs" |o--|| "AuditEntityType" : "enum:entityType"
    "corretor_studio_audit_logs" |o--|| "AuditAction" : "enum:action"
    "corretor_studio_audit_logs" }o--|o corretor_studio_profiles : "actor"
    "corretor_studio_tasks" |o--|| "TaskType" : "enum:taskType"
    "corretor_studio_tasks" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_tasks" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_tasks" |o--|o corretor_studio_lead_activities : "activity"
    "corretor_studio_task_assignees" |o--|| "TaskAssigneeStatus" : "enum:status"
    "corretor_studio_task_assignees" }o--|| corretor_studio_tasks : "task"
    "corretor_studio_task_assignees" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_leads_schedule" |o--|o "InviteDispatchStatus" : "enum:inviteDispatchStatus"
    "corretor_studio_leads_schedule" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_public_schedule_rsvp_links" }o--|| corretor_studio_leads_schedule : "schedule"
    "corretor_studio_public_schedule_event_outbox" }o--|| corretor_studio_leads_schedule : "schedule"
    "corretor_studio_public_schedule_event_outbox" }o--|o corretor_studio_public_schedule_rsvp_links : "rsvpLink"
    "corretor_studio_lead_finalized" |o--|| "ContractType" : "enum:contractType"
    "corretor_studio_lead_finalized" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_finalized" }o--|o corretor_studio_profiles : "closer"
    "corretor_studio_commission_entry" }o--|| corretor_studio_teams : "team"
    "corretor_studio_commission_entry" |o--|o corretor_studio_lead_finalized : "leadFinalized"
    "corretor_studio_commission_entry" }o--|o corretor_studio_profiles : "sdr"
    "corretor_studio_commission_entry" }o--|o corretor_studio_profiles : "closer"
    "corretor_studio_commission_installment" |o--|| "CommissionInstallmentStatus" : "enum:status"
    "corretor_studio_commission_installment" }o--|| corretor_studio_commission_entry : "entry"
    "corretor_studio_lead_finalized_holders" |o--|| corretor_studio_lead_finalized : "leadFinalized"
    "corretor_studio_lead_finalized_dependents" }o--|| corretor_studio_lead_finalized : "leadFinalized"
    "corretor_studio_lead_portfolio" |o--|| "PortfolioStatus" : "enum:portfolioStatus"
    "corretor_studio_lead_portfolio" |o--|| "RenewalStatus" : "enum:renewalStatus"
    "corretor_studio_lead_portfolio" |o--|| "PortfolioSource" : "enum:source"
    "corretor_studio_lead_portfolio" |o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_portfolio" }o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_attachments" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_attachments" }o--|| corretor_studio_profiles : "uploader"
    "corretor_studio_lead_proposal_reviews" |o--|| "LeadProposalReviewStatus" : "enum:status"
    "corretor_studio_lead_proposal_reviews" |o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_proposal_reviews" }o--|o corretor_studio_profiles : "reviewedBy"
    "corretor_studio_lead_required_documents" |o--|| "LeadRequiredDocumentType" : "enum:documentType"
    "corretor_studio_lead_required_documents" |o--|| "LeadRequiredDocumentStatus" : "enum:status"
    "corretor_studio_lead_required_documents" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_required_documents" }o--|o corretor_studio_lead_attachments : "attachment"
    "corretor_studio_lead_required_documents" }o--|o corretor_studio_profiles : "reviewedBy"
    "corretor_studio_pending_operators" |o--}o "UserFunction" : "enum:functions"
    "corretor_studio_pending_operators" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "corretor_studio_pending_operators" }o--|| corretor_studio_profiles : "manager"
    "corretor_studio_pending_operators" }o--|o corretor_studio_teams : "team"
    "corretor_studio_teams" }o--|| corretor_studio_profiles : "master"
    "corretor_studio_teams" }o--|o corretor_studio_profiles : "deletedBy"
    "team_registration_links" }o--|| corretor_studio_teams : "team"
    "team_registration_requests" |o--|| "TeamRegistrationRequestStatus" : "enum:status"
    "team_registration_requests" }o--|| team_registration_links : "link"
    "team_registration_requests" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_filter_presets" |o--|| "FilterPresetScope" : "enum:scope"
    "corretor_studio_team_filter_presets" |o--|| "FilterPresetVisibility" : "enum:visibility"
    "corretor_studio_team_filter_presets" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_filter_presets" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_team_status_rules" |o--|| "TeamStatusRuleType" : "enum:type"
    "corretor_studio_team_status_rules" |o--|| "LeadStatus" : "enum:targetStatus"
    "corretor_studio_team_status_rules" |o--|o "LeadStatus" : "enum:requiredStatus"
    "corretor_studio_team_status_rules" |o--|o "TeamLeadTimeUnit" : "enum:leadTimeUnit"
    "corretor_studio_team_status_rules" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_status_rules" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_lead_custom_field_definitions" |o--|| "LeadCustomFieldType" : "enum:type"
    "corretor_studio_lead_custom_field_definitions" }o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_custom_field_definitions" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_lead_custom_field_values" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_custom_field_values" }o--|| corretor_studio_lead_custom_field_definitions : "definition"
    "corretor_studio_team_automation_rules" |o--|| "TeamAutomationTriggerType" : "enum:triggerType"
    "corretor_studio_team_automation_rules" |o--|| "TeamAutomationActionType" : "enum:actionType"
    "corretor_studio_team_automation_rules" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_automation_rules" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_team_automation_run_logs" |o--|| "TeamAutomationRunStatus" : "enum:status"
    "corretor_studio_team_automation_run_logs" }o--|| corretor_studio_team_automation_rules : "rule"
    "corretor_studio_team_automation_run_logs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_studio_webhook_configs" |o--|| "StudioWebhookTokenExpiryMode" : "enum:expiryMode"
    "corretor_studio_team_studio_webhook_configs" |o--|| corretor_studio_teams : "team"
    "corretor_studio_team_studio_webhook_configs" }o--|| corretor_studio_profiles : "updatedBy"
    "corretor_studio_team_studio_webhook_request_logs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_mcp_oauth_grants" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_mcp_oauth_grants" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_team_mcp_oauth_grants" }o--|| corretor_studio_mcp_oauth_clients : "client"
    "corretor_studio_mcp_oauth_codes" }o--|| corretor_studio_teams : "team"
    "corretor_studio_mcp_oauth_codes" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_mcp_oauth_codes" }o--|| corretor_studio_mcp_oauth_clients : "client"
    "corretor_studio_team_radar_pixel_configs" |o--|| corretor_studio_teams : "team"
    "corretor_studio_team_radar_pixel_configs" }o--|| corretor_studio_profiles : "updatedBy"
    "corretor_studio_team_radar_pixel_hit_logs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_webhooks" |o--|| "TeamWebhookDirection" : "enum:direction"
    "corretor_studio_team_webhooks" |o--|| "TeamWebhookStatus" : "enum:status"
    "corretor_studio_team_webhooks" |o--|o "TeamWebhookDestinationPreset" : "enum:destinationPreset"
    "corretor_studio_team_webhooks" |o--}o "TeamWebhookEventKey" : "enum:selectedEvents"
    "corretor_studio_team_webhooks" |o--|o "StudioWebhookTokenExpiryMode" : "enum:expiryMode"
    "corretor_studio_team_webhooks" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_webhooks" }o--|| corretor_studio_profiles : "updatedBy"
    "corretor_studio_team_webhook_event_logs" |o--|| "TeamWebhookDirection" : "enum:direction"
    "corretor_studio_team_webhook_event_logs" |o--|| "TeamWebhookLogResult" : "enum:result"
    "corretor_studio_team_webhook_event_logs" |o--|o "TeamWebhookEventKey" : "enum:eventKey"
    "corretor_studio_team_webhook_event_logs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_webhook_event_logs" }o--|| corretor_studio_team_webhooks : "webhook"
    "corretor_studio_team_webhook_inbound_events" |o--|| "TeamWebhookInboundEventStatus" : "enum:status"
    "corretor_studio_team_webhook_inbound_events" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_webhook_inbound_events" }o--|| corretor_studio_team_webhooks : "webhook"
    "corretor_studio_lead_reschedule_alerts" }o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_reschedule_alerts" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_team_api_resource_activations" |o--|| "TeamApiResourceStatus" : "enum:status"
    "corretor_studio_team_api_resource_activations" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_api_request_logs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_webhook_outbox" |o--|| "TeamWebhookEventKey" : "enum:eventKey"
    "corretor_studio_team_webhook_outbox" |o--|| "TeamWebhookOutboxStatus" : "enum:status"
    "corretor_studio_team_webhook_outbox" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_webhook_outbox" }o--|| corretor_studio_team_webhooks : "webhook"
    "corretor_studio_notifications" |o--|| "NotificationType" : "enum:type"
    "corretor_studio_notifications" }o--|| corretor_studio_profiles : "recipient"
    "corretor_studio_notifications" }o--|o corretor_studio_profiles : "actor"
    "corretor_studio_notifications" }o--|| corretor_studio_teams : "team"
    "meeting_follow_up_digest_logs" }o--|| corretor_studio_profiles : "recipient"
    "meeting_follow_up_digest_logs" }o--|| corretor_studio_teams : "team"
    "bethania_verification_challenges" }o--|| corretor_studio_profiles : "profile"
    "bethania_sender_configs" }o--|o corretor_studio_profiles : "updatedBy"
    "bethania_global_controls" }o--|o corretor_studio_profiles : "updatedBy"
    "bethania_event_controls" }o--|o corretor_studio_profiles : "updatedBy"
    "bethania_outbox" |o--|| "BethaniaOutboxStatus" : "enum:status"
    "bethania_outbox" }o--|| corretor_studio_profiles : "profile"
    "bethania_delivery_logs" |o--|| "BethaniaOutboxStatus" : "enum:status"
    "bethania_delivery_logs" }o--|o bethania_outbox : "outbox"
    "bethania_delivery_logs" }o--|o corretor_studio_profiles : "recipient"
    "corretor_studio_profile_web_push_subscriptions" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_profile_web_push_consents" |o--|| "WebPushConsentStatus" : "enum:status"
    "corretor_studio_profile_web_push_consents" |o--|| corretor_studio_profiles : "profile"
    "corretor_studio_platform_purchases" |o--|| "PlatformPurchaseType" : "enum:purchase_type"
    "corretor_studio_platform_purchases" |o--|| "PlatformPurchaseStatus" : "enum:status"
    "corretor_studio_platform_purchases" |o--|| "AsaasAccount" : "enum:asaas_account"
    "corretor_studio_platform_purchases" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_platform_purchases" }o--|o corretor_studio_teams : "team"
    "corretor_studio_asaas_notification_backfill" |o--|| "AsaasNotificationBackfillStatus" : "enum:status"
    "corretor_studio_pending_actions" |o--|| "PendingActionType" : "enum:actionType"
    "corretor_studio_pending_actions" |o--|| "PendingActionStatus" : "enum:status"
    "corretor_studio_pending_actions" |o--|o "AsaasAccount" : "enum:asaasAccount"
    "corretor_studio_pending_actions" }o--|| corretor_studio_profiles : "master"
    "corretor_studio_pending_actions" }o--|o corretor_studio_teams : "team"
    "corretor_studio_team_members" |o--|| "UserRole" : "enum:role"
    "corretor_studio_team_members" |o--}o "UserFunction" : "enum:functions"
    "corretor_studio_team_members" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_members" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_team_transfer_routes" }o--|| corretor_studio_teams : "sourceTeam"
    "corretor_studio_team_transfer_routes" }o--|| corretor_studio_teams : "targetTeam"
    "corretor_studio_team_transfer_routes" }o--|o corretor_studio_profiles : "creator"
    "corretor_studio_lead_transfers" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_transfers" }o--|| corretor_studio_teams : "fromTeam"
    "corretor_studio_lead_transfers" }o--|| corretor_studio_teams : "toTeam"
    "corretor_studio_lead_transfers" }o--|| corretor_studio_profiles : "transferredByProfile"
    "corretor_studio_lead_transfers" }o--|o corretor_studio_profiles : "receivedByProfile"
    "corretor_studio_email_credit_subscriptions" |o--|| "EmailCreditPlan" : "enum:plan"
    "corretor_studio_email_credit_subscriptions" |o--|| "EmailCreditSubscriptionStatus" : "enum:status"
    "corretor_studio_email_credit_subscriptions" |o--|| corretor_studio_teams : "team"
    "corretor_studio_email_credit_payment_grants" |o--|| "EmailCreditPlan" : "enum:plan"
    "corretor_studio_email_credit_payment_grants" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "corretor_studio_email_credit_usages" }o--|| corretor_studio_email_credit_subscriptions : "subscription"
    "corretor_studio_team_email_campaign_limit_grants" |o--|| corretor_studio_teams : "team"
    "corretor_studio_email_templates" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_templates" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_email_templates" }o--|o backoffice_users : "managedByBackofficeUser"
    "corretor_studio_email_templates" }o--|o corretor_studio_profiles : "approver"
    "corretor_studio_email_templates" }o--|o corretor_studio_profiles : "rejecter"
    "corretor_studio_email_templates" ||--|| corretor_studio_email_templates : "versionGroup"
    "corretor_studio_email_template_history" }o--|| corretor_studio_email_templates : "template"
    "corretor_studio_email_template_history" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_template_history" }o--|o corretor_studio_profiles : "actor"
    "corretor_studio_email_contact_lists" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_contact_lists" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_email_contact_lists" }o--|o backoffice_users : "managedByBackofficeUser"
    "corretor_studio_email_contact_lists" }o--|o corretor_studio_radar_segments : "radarSegment"
    "corretor_studio_email_import_jobs" |o--|o "EmailImportRiskLevel" : "enum:riskLevel"
    "corretor_studio_email_import_jobs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_import_jobs" }o--|| corretor_studio_email_contact_lists : "list"
    "corretor_studio_email_import_jobs" }o--|| corretor_studio_profiles : "requester"
    "corretor_studio_email_import_jobs" }o--|o backoffice_users : "managedByBackofficeUser"
    "corretor_studio_email_contacts" }o--|| corretor_studio_email_contact_lists : "list"
    "corretor_studio_email_contact_radar_sync_outbox" |o--|| "EmailContactRadarSyncOutboxStatus" : "enum:status"
    "corretor_studio_email_contact_radar_sync_outbox" |o--|| corretor_studio_email_contacts : "emailContact"
    "corretor_studio_email_contact_radar_sync_outbox" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_contact_radar_sync_outbox" }o--|o corretor_studio_email_import_jobs : "emailImportJob"
    "corretor_studio_email_campaigns" |o--|| "EmailCampaignStatus" : "enum:status"
    "corretor_studio_email_campaigns" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_campaigns" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_email_campaigns" }o--|o backoffice_users : "managedByBackofficeUser"
    "corretor_studio_email_campaigns" }o--|| corretor_studio_email_templates : "template"
    "corretor_studio_email_campaigns" }o--|o corretor_studio_email_contact_lists : "contactList"
    "corretor_studio_email_campaigns" |o--|o corretor_studio_email_campaigns : "parentCampaign"
    "corretor_studio_email_campaign_dispatches" |o--|| "EmailCampaignDispatchStatus" : "enum:status"
    "corretor_studio_email_campaign_dispatches" |o--|| "EmailCampaignBatchIdempotencyScheme" : "enum:batchIdempotencyScheme"
    "corretor_studio_email_campaign_dispatches" }o--|| corretor_studio_email_campaigns : "campaign"
    "corretor_studio_email_campaign_dispatches" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_campaign_dispatches" }o--|| corretor_studio_email_templates : "template"
    "corretor_studio_email_campaign_dispatches" }o--|o corretor_studio_email_contact_lists : "contactList"
    "corretor_studio_email_campaign_dispatches" }o--|| corretor_studio_profiles : "triggerer"
    "corretor_studio_email_logs" |o--|| "EmailLogCategory" : "enum:category"
    "corretor_studio_email_logs" |o--|| "EmailLogStatus" : "enum:status"
    "corretor_studio_email_logs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_email_logs" }o--|o corretor_studio_email_campaigns : "campaign"
    "corretor_studio_email_logs" }o--|o corretor_studio_email_campaign_dispatches : "dispatch"
    "corretor_studio_email_events" |o--|| "EmailEventType" : "enum:type"
    "corretor_studio_email_events" }o--|| corretor_studio_email_logs : "log"
    "email_orphan_events" |o--|| "EmailOrphanEventStatus" : "enum:status"
    "corretor_studio_resend_webhook_processing_failures" |o--|| "ResendWebhookProcessingFailureStatus" : "enum:status"
    "corretor_studio_public_form_queue_event_failures" |o--|| "PublicFormQueueEventKind" : "enum:kind"
    "corretor_studio_public_form_queue_event_failures" |o--|| "PublicFormQueueEventFailureStatus" : "enum:status"
    "corretor_studio_queue_processing_failures" |o--|| "QueueProcessingFailureStatus" : "enum:status"
    "backoffice_products" |o--|| "BackofficeProductType" : "enum:type"
    "backoffice_products" |o--|| "BackofficeProductBillingMode" : "enum:billingMode"
    "backoffice_subscription_change_orders" |o--|| "BackofficeSubscriptionChangeOrderStatus" : "enum:status"
    "backoffice_subscription_change_orders" |o--|o "BackofficeAdhesionBillingCycle" : "enum:currentCycle"
    "backoffice_subscription_change_orders" |o--|| "BackofficeAdhesionBillingCycle" : "enum:targetCycle"
    "backoffice_subscription_change_orders" |o--|| "BackofficeSubscriptionChangeOrderOverrideStatus" : "enum:overrideStatus"
    "backoffice_subscription_change_orders" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "backoffice_subscription_change_orders" }o--|| corretor_studio_profiles : "masterProfile"
    "backoffice_subscription_change_orders" }o--|o backoffice_products : "currentProduct"
    "backoffice_subscription_change_orders" }o--|| backoffice_products : "targetProduct"
    "backoffice_subscription_change_orders" }o--|o corretor_studio_profiles : "overrideApprovedBy"
    "backoffice_subscription_change_orders" }o--|o backoffice_users : "createdByBackofficeUser"
    "backoffice_subscription_change_order_events" |o--|o "SubscriptionLifecycleEvent" : "enum:eventType"
    "backoffice_subscription_change_order_events" }o--|| backoffice_subscription_change_orders : "changeOrder"
    "backoffice_subscription_change_order_events" }o--|o corretor_studio_profiles : "actor"
    "backoffice_features" |o--|| "BackofficeFeatureAccessMode" : "enum:accessMode"
    "backoffice_features" |o--|| "BackofficeFeatureAccessLevel" : "enum:defaultAccessLevel"
    "backoffice_features" |o--|o backoffice_features : "parent"
    "backoffice_feature_waitlist_entries" }o--|| backoffice_features : "feature"
    "backoffice_feature_waitlist_entries" }o--|| corretor_studio_profiles : "profile"
    "backoffice_feature_access_rules" |o--|| "BackofficeAccessPrincipal" : "enum:principal"
    "backoffice_feature_access_rules" |o--|| "BackofficeFeatureAccessLevel" : "enum:accessLevel"
    "backoffice_feature_access_rules" }o--|| backoffice_features : "feature"
    "backoffice_feature_grants" |o--|| "BackofficeFeatureGrantType" : "enum:grantType"
    "backoffice_feature_grants" |o--|| "BackofficeFeatureAccessLevel" : "enum:accessLevel"
    "backoffice_feature_grants" |o--|| "BackofficeBetaTeamScope" : "enum:betaTeamScope"
    "backoffice_feature_grants" }o--|| backoffice_features : "feature"
    "backoffice_feature_grants" }o--|| corretor_studio_profiles : "profile"
    "backoffice_feature_grant_teams" }o--|| backoffice_feature_grants : "grant"
    "backoffice_feature_grant_teams" }o--|| corretor_studio_teams : "team"
    "backoffice_product_payment_rules" |o--|| "BackofficePaymentMethod" : "enum:paymentMethod"
    "backoffice_product_payment_rules" |o--|| "BackofficeAdhesionBillingCycle" : "enum:billingCycle"
    "backoffice_product_payment_rules" |o--|| "InstallmentSplitMode" : "enum:installmentSplitMode"
    "backoffice_product_payment_rules" }o--|| backoffice_products : "product"
    "backoffice_lead_status_transition_field_rules" |o--|| "LeadStatus" : "enum:targetStatus"
    "backoffice_lead_status_transition_field_rules" |o--|| "BackofficeLeadTransitionFieldKey" : "enum:fieldKey"
    "backoffice_lead_status_transition_field_rules" }o--|| corretor_studio_profiles : "updatedBy"
    "backoffice_lead_status_transition_gates" |o--|| "BackofficeLeadTransitionGateType" : "enum:gateType"
    "backoffice_lead_status_transition_gates" |o--|o "LeadStatus" : "enum:sourceStatus"
    "backoffice_lead_status_transition_gates" |o--|o "LeadStatus" : "enum:targetStatus"
    "backoffice_lead_status_transition_gates" }o--|| corretor_studio_profiles : "updatedBy"
    "backoffice_crm_lead_status_transition_gates" |o--|| "BackofficeLeadTransitionGateType" : "enum:gateType"
    "backoffice_crm_lead_status_transition_gates" |o--|o "BackofficeLeadStatus" : "enum:sourceStatus"
    "backoffice_crm_lead_status_transition_gates" |o--|o "BackofficeLeadStatus" : "enum:targetStatus"
    "backoffice_crm_lead_status_transition_gates" }o--|| corretor_studio_profiles : "updatedBy"
    "backoffice_radar_outbox_throughput_configs" }o--|o corretor_studio_profiles : "updatedBy"
    "backoffice_crm_lead_status_transition_field_rules" |o--|| "BackofficeLeadStatus" : "enum:targetStatus"
    "backoffice_crm_lead_status_transition_field_rules" |o--|| "BackofficeLeadTransitionFieldKey" : "enum:fieldKey"
    "backoffice_crm_lead_status_transition_field_rules" }o--|| corretor_studio_profiles : "updatedBy"
    "backoffice_user_subscriptions" |o--|| "BackofficeSubscriptionStatus" : "enum:status"
    "backoffice_user_subscriptions" |o--|o "BackofficeAdhesionBillingCycle" : "enum:cycle"
    "backoffice_user_subscriptions" }o--|| corretor_studio_profiles : "profile"
    "backoffice_user_subscriptions" }o--|| backoffice_products : "product"
    "corretor_studio_profile_subscriptions" |o--|| "AsaasAccount" : "enum:asaasSubscriptionAccount"
    "corretor_studio_profile_subscriptions" |o--|o "SubscriptionStatus" : "enum:subscriptionStatus"
    "corretor_studio_profile_subscriptions" |o--|o "SubscriptionPlan" : "enum:subscriptionPlan"
    "corretor_studio_profile_subscriptions" |o--|| corretor_studio_profiles : "profile"
    "corretor_studio_profile_subscriptions" |o--|o backoffice_adhesions : "adhesion"
    "corretor_studio_profile_subscriptions" }o--|o backoffice_products : "product"
    "legacy_recurrence_cutovers" |o--|| corretor_studio_profiles : "profile"
    "corretor_studio_subscription_change_logs" |o--|o "SubscriptionLifecycleEvent" : "enum:eventType"
    "corretor_studio_subscription_change_logs" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_subscription_change_logs" }o--|o corretor_studio_profiles : "actor"
    "billing_checkout_intents" |o--|| "AsaasAccount" : "enum:asaasAccount"
    "billing_checkout_intents" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_asaas_account_migrations" |o--|| "AsaasAccountMigrationStatus" : "enum:status"
    "corretor_studio_asaas_account_migrations" |o--|o "AsaasAccountMigrationStatus" : "enum:resume_status"
    "corretor_studio_asaas_migration_execution_manifests" |o--|| corretor_studio_asaas_account_migrations : "migration"
    "corretor_studio_asaas_card_reauthorizations" |o--|| corretor_studio_asaas_account_migrations : "migration"
    "corretor_studio_asaas_card_reauthorization_attempts" |o--|| "AsaasCardReauthorizationAttemptStatus" : "enum:status"
    "corretor_studio_asaas_card_reauthorization_attempts" }o--|| corretor_studio_asaas_card_reauthorizations : "reauthorization"
    "corretor_studio_profile_subscription_capacities" |o--|| corretor_studio_profile_subscriptions : "profileSubscription"
    "email_team_settings" |o--|| "EmailSendingHealthStatus" : "enum:sendingHealthStatus"
    "email_team_settings" |o--|| corretor_studio_teams : "team"
    "corretor_studio_email_team_domain_events" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_form_domains" |o--|| "TeamFormDomainStatus" : "enum:status"
    "corretor_studio_team_form_domains" |o--|| corretor_studio_teams : "team"
    "corretor_studio_team_studio_domains" |o--|| "TeamStudioDomainStatus" : "enum:status"
    "corretor_studio_team_studio_domains" |o--|o "TeamStudioDnsAuditStatus" : "enum:dnsAuditStatus"
    "corretor_studio_team_studio_domains" |o--|| corretor_studio_teams : "team"
    "corretor_studio_team_landing_domains" |o--|| "TeamLandingDomainStatus" : "enum:status"
    "corretor_studio_team_landing_domains" |o--|| corretor_studio_teams : "team"
    "email_team_senders" }o--|| corretor_studio_teams : "team"
    "email_team_variables" |o--|| "EmailVariableValueSource" : "enum:valueSource"
    "email_team_variables" }o--|| corretor_studio_teams : "team"
    "profile_user_type_assignments" |o--|| corretor_studio_profiles : "profile"
    "profile_user_type_assignments" }o--|| profile_user_types : "userType"
    "profile_user_type_assignments" }o--|o corretor_studio_profiles : "assignedBy"
    "corretor_studio_radar_profiles" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_identities" |o--|| "RadarIdentityType" : "enum:type"
    "corretor_studio_radar_identities" }o--|| corretor_studio_radar_profiles : "profile"
    "corretor_studio_radar_identities" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_source_links" |o--|| "RadarSourceType" : "enum:sourceType"
    "corretor_studio_radar_source_links" }o--|| corretor_studio_radar_profiles : "profile"
    "corretor_studio_radar_source_links" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_events" }o--|| corretor_studio_radar_profiles : "profile"
    "corretor_studio_radar_events" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_channel_consents" |o--|| "RadarChannel" : "enum:channel"
    "corretor_studio_radar_channel_consents" |o--|| "RadarConsentStatus" : "enum:status"
    "corretor_studio_radar_channel_consents" |o--|o "RadarConsentReason" : "enum:reason"
    "corretor_studio_radar_channel_consents" }o--|| corretor_studio_radar_profiles : "profile"
    "corretor_studio_radar_channel_consents" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_segments" |o--|| "SegmentSourceType" : "enum:sourceType"
    "corretor_studio_radar_segments" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_segments" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_radar_segments" |o--|o corretor_studio_radar_segments : "parent"
    "corretor_studio_radar_segments" }o--|o corretor_studio_email_campaigns : "sourceCampaign"
    "corretor_studio_team_radar_field_definitions" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_radar_field_definitions" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_team_radar_field_definitions" }o--|o corretor_studio_radar_import_jobs : "importJob"
    "corretor_studio_radar_import_jobs" }o--|| corretor_studio_teams : "team"
    "corretor_studio_radar_import_jobs" }o--|| corretor_studio_profiles : "requester"
    "backoffice_bot_channels" |o--|| "BackofficeBotChannelType" : "enum:channelType"
    "backoffice_bot_channels" |o--|| "BackofficeBotChannelStatus" : "enum:status"
    "backoffice_bot_auth_challenges" |o--|| "BackofficeBotAuthChallengeSource" : "enum:source"
    "backoffice_bot_auth_challenges" |o--|| "BackofficeBotAuthChallengeStatus" : "enum:status"
    "backoffice_bot_auth_challenges" }o--|o corretor_studio_profiles : "profile"
    "backoffice_bot_user_links" |o--|| "BackofficeBotUserLinkSource" : "enum:linkedBy"
    "backoffice_bot_user_links" }o--|| corretor_studio_profiles : "profile"
    "backoffice_bot_user_links" |o--|o backoffice_bot_auth_challenges : "authChallenge"
    "backoffice_bot_sessions" }o--|| backoffice_bot_user_links : "userLink"
    "backoffice_bot_sessions" }o--|| corretor_studio_teams : "team"
    "backoffice_bot_messages" |o--|| "BackofficeBotMessageDirection" : "enum:direction"
    "backoffice_bot_messages" }o--|| backoffice_bot_channels : "channel"
    "backoffice_bot_messages" }o--|o backoffice_bot_user_links : "userLink"
    "backoffice_bot_notification_preferences" }o--|| corretor_studio_profiles : "profile"
    "backoffice_bot_event_outbox" |o--|| "BackofficeBotEventOutboxStatus" : "enum:status"
    "backoffice_bot_event_outbox" }o--|| corretor_studio_profiles : "profile"
    "backoffice_bot_outbound_delivery" |o--|| "BackofficeBotOutboundDeliveryStatus" : "enum:status"
    "backoffice_bot_ai_configurations" |o--|| "BackofficeBotAiProvider" : "enum:primaryProvider"
    "backoffice_bot_ai_configurations" }o--|o corretor_studio_profiles : "updatedByProfile"
    "backoffice_bot_ai_interactions" |o--|| "BackofficeBotAiCapability" : "enum:capability"
    "backoffice_bot_ai_interactions" |o--|| "BackofficeBotAiInteractionStatus" : "enum:status"
    "backoffice_bot_ai_interactions" }o--|o backoffice_bot_messages : "inboundMessage"
    "backoffice_bot_ai_interactions" }o--|o backoffice_bot_user_links : "userLink"
    "backoffice_bot_ai_interactions" }o--|o corretor_studio_profiles : "profile"
    "backoffice_bot_ai_attempts" |o--|| "BackofficeBotAiProvider" : "enum:provider"
    "backoffice_bot_ai_attempts" |o--|| "BackofficeBotAiCapability" : "enum:capability"
    "backoffice_bot_ai_attempts" |o--|| "BackofficeBotAiAttemptStatus" : "enum:status"
    "backoffice_bot_ai_attempts" }o--|| backoffice_bot_ai_interactions : "interaction"
    "backoffice_bot_ai_proposals" |o--|| "BackofficeBotAiActionProposalStatus" : "enum:status"
    "backoffice_bot_ai_proposals" }o--|| backoffice_bot_user_links : "userLink"
    "backoffice_bot_ai_proposals" }o--|o corretor_studio_profiles : "profile"
    "backoffice_bot_ai_proposals" }o--|o backoffice_bot_ai_interactions : "interaction"
    "backoffice_bot_ai_feedback" |o--|| "BackofficeBotAiFeedbackType" : "enum:type"
    "backoffice_bot_ai_feedback" }o--|| backoffice_bot_ai_interactions : "interaction"
    "backoffice_bot_ai_feedback" }o--|o backoffice_bot_user_links : "userLink"
    "backoffice_bot_ai_daily_usage" |o--|| "BackofficeBotAiProvider" : "enum:provider"
    "backoffice_bot_ai_daily_usage" |o--|| "BackofficeBotAiCapability" : "enum:capability"
    "asaas_webhook_events" |o--|| "AsaasWebhookEventStatus" : "enum:status"
    "asaas_webhook_events" |o--|| "AsaasAccount" : "enum:account"
    "payment_provider_event_inbox" |o--|| "PaymentProviderEventInboxStatus" : "enum:status"
    "payment_provider_event_outbox" |o--|| "PaymentProviderEventOutboxStatus" : "enum:status"
    "payment_provider_event_outbox" }o--|| payment_provider_event_inbox : "inbox"
    "payment_provider_configs" |o--|| "PaymentProviderKey" : "enum:provider_key"
    "payment_provider_configs" |o--|| "PaymentProviderEnvironment" : "enum:environment"
    "payment_provider_configs" |o--|| "PaymentProviderRolloutState" : "enum:rollout_state"
    "payment_provider_configs" |o--|| "PaymentProviderHealthStatus" : "enum:health_status"
    "payment_provider_credentials" }o--|| payment_provider_configs : "config"
    "payment_provider_credentials" }o--|o corretor_studio_profiles : "updatedBy"
    "payment_provider_identities" |o--|| "PaymentProviderKey" : "enum:provider_key"
    "payment_provider_identities" |o--|| "PaymentProviderEnvironment" : "enum:environment"
    "payment_provider_identities" |o--|| "PaymentProviderIdentityType" : "enum:identity_type"
    "payment_provider_identities" |o--|| "PaymentProviderRoute" : "enum:route"
    "payment_provider_migration_gates" |o--|| "PaymentProviderRoute" : "enum:source_route"
    "payment_provider_migration_gates" |o--|| "PaymentProviderRoute" : "enum:target_route"
    "payment_provider_migration_gates" |o--|| "PaymentProviderEnvironment" : "enum:environment"
    "payment_provider_migration_gates" |o--|| "PaymentProviderMigrationGateStatus" : "enum:status"
    "payment_provider_migration_gates" }o--|| corretor_studio_profiles : "authorizedBy"
    "payment_provider_sessions" |o--|| "PaymentProviderEnvironment" : "enum:environment"
    "payment_provider_sessions" |o--|| "PaymentProviderKey" : "enum:provider_key"
    "payment_provider_sessions" |o--|| "PaymentProviderRoute" : "enum:route"
    "payment_provider_sessions" |o--|| "PaymentProviderSessionStatus" : "enum:status"
    "payment_provider_attempts" |o--|| "PaymentProviderKey" : "enum:provider_key"
    "payment_provider_attempts" |o--|| "PaymentProviderEnvironment" : "enum:environment"
    "payment_provider_attempts" |o--|| "PaymentProviderAttemptStatus" : "enum:status"
    "payment_provider_attempts" }o--|| payment_provider_sessions : "session"
    "backoffice_bot_host_settings" |o--|| "BackofficeBotHostApplyStatus" : "enum:lastApplyStatus"
    "backoffice_bot_host_ops_jobs" |o--|| "BackofficeBotHostOpsJobType" : "enum:type"
    "backoffice_bot_host_ops_jobs" |o--|| "BackofficeBotHostOpsJobStatus" : "enum:status"
    "backoffice_bot_host_ops_jobs" }o--|| corretor_studio_profiles : "requestedBy"
    "corretor_studio_public_form_settings" |o--}o "UserRole" : "enum:approverRoles"
    "corretor_studio_public_form_settings" |o--|| corretor_studio_teams : "team"
    "corretor_studio_public_forms" |o--|| "PublicFormStatus" : "enum:status"
    "corretor_studio_public_forms" |o--|| "PublicFormApprovalStatus" : "enum:approvalStatus"
    "corretor_studio_public_forms" }o--|| corretor_studio_teams : "team"
    "corretor_studio_public_forms" }o--|| corretor_studio_profiles : "creator"
    "corretor_studio_public_forms" }o--|o corretor_studio_profiles : "assignedSdr"
    "corretor_studio_public_forms" }o--|o corretor_studio_profiles : "reviewer"
    "corretor_studio_public_forms" }o--|o backoffice_users : "managedByBackofficeUser"
    "corretor_studio_landing_pages" |o--|| "LandingPageStatus" : "enum:status"
    "corretor_studio_landing_pages" }o--|| corretor_studio_teams : "team"
    "corretor_studio_landing_pages" }o--|| corretor_studio_public_forms : "publicForm"
    "corretor_studio_landing_pages" }o--|| corretor_studio_profiles : "createdBy"
    "corretor_studio_landing_page_publications" }o--|| corretor_studio_landing_pages : "landingPage"
    "corretor_studio_landing_page_publications" }o--|| corretor_studio_profiles : "publishedBy"
    "corretor_studio_landing_analytics_events" }o--|| corretor_studio_teams : "team"
    "corretor_studio_landing_analytics_events" }o--|| corretor_studio_landing_pages : "landingPage"
    "corretor_studio_landing_analytics_events" }o--|| corretor_studio_landing_page_publications : "publication"
    "corretor_studio_public_form_eligible_closers" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_eligible_closers" }o--|| corretor_studio_profiles : "profile"
    "corretor_studio_public_form_questions" |o--|| "PublicFormQuestionType" : "enum:type"
    "corretor_studio_public_form_questions" |o--|o "PublicFormMappingTarget" : "enum:mappingTarget"
    "corretor_studio_public_form_questions" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_options" }o--|| corretor_studio_public_form_questions : "question"
    "corretor_studio_public_form_rules" |o--|| "PublicFormRuleOperator" : "enum:operator"
    "corretor_studio_public_form_rules" |o--|| "PublicFormRuleAction" : "enum:action"
    "corretor_studio_public_form_rules" |o--|| "PublicFormRuleAction" : "enum:elseAction"
    "corretor_studio_public_form_rules" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_rules" }o--|| corretor_studio_public_form_questions : "sourceQuestion"
    "corretor_studio_public_form_rules" }o--|o corretor_studio_public_form_questions : "targetQuestion"
    "corretor_studio_public_form_score_bands" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_publications" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_publications" }o--|| corretor_studio_profiles : "publishedBy"
    "corretor_studio_public_form_submissions" |o--|| "PublicFormCompletionStatus" : "enum:completionStatus"
    "corretor_studio_public_form_submissions" |o--|| "PublicFormSubmissionStatus" : "enum:status"
    "corretor_studio_public_form_submissions" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_submissions" }o--|| corretor_studio_public_form_publications : "publication"
    "corretor_studio_public_form_submissions" }o--|o corretor_studio_leads : "lead"
    "corretor_studio_team_meeting_slot_reservations" |o--|| "TeamMeetingSlotReservationSource" : "enum:source"
    "corretor_studio_team_meeting_slot_reservations" |o--|| "TeamMeetingSlotReservationState" : "enum:state"
    "corretor_studio_team_meeting_slot_reservations" }o--|| corretor_studio_teams : "team"
    "corretor_studio_team_meeting_slot_reservations" }o--|o corretor_studio_leads : "lead"
    "corretor_studio_team_meeting_slot_reservations" }o--|o corretor_studio_public_form_submissions : "publicFormSubmission"
    "corretor_studio_public_form_answers" }o--|| corretor_studio_public_form_submissions : "submission"
    "corretor_studio_public_form_answers" }o--|o corretor_studio_public_form_questions : "question"
    "corretor_studio_public_form_metric_events" |o--|| "PublicFormMetricType" : "enum:eventType"
    "corretor_studio_public_form_metric_events" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_metric_events" }o--|| corretor_studio_public_form_publications : "publication"
    "corretor_studio_public_form_metric_events" }o--|o corretor_studio_public_form_questions : "question"
    "corretor_studio_public_form_journey_sessions" |o--|| "PublicFormJourneyState" : "enum:state"
    "corretor_studio_public_form_journey_sessions" }o--|| corretor_studio_public_forms : "form"
    "corretor_studio_public_form_journey_sessions" }o--|| corretor_studio_public_form_publications : "publication"
    "backoffice_lead_extractions" |o--|| "BackofficeLeadExtractionStatus" : "enum:status"
    "backoffice_lead_extractions" }o--|| corretor_studio_profiles : "profile"
    "backoffice_lead_extraction_results" |o--|o "BackofficeCompanyType" : "enum:type"
    "backoffice_lead_extraction_results" }o--|| backoffice_lead_extractions : "extraction"
    "corretor_studio_public_form_templates" }o--|o corretor_studio_teams : "team"
    "corretor_studio_lead_tags" }o--|| corretor_studio_teams : "team"
    "corretor_studio_lead_tag_assignments" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_tag_assignments" }o--|| corretor_studio_lead_tags : "tag"
    "corretor_studio_lead_document_requests" |o--|| "LeadDocumentRequestStatus" : "enum:status"
    "corretor_studio_lead_document_requests" }o--|| corretor_studio_leads : "lead"
    "corretor_studio_lead_document_requests" }o--|| corretor_studio_profiles : "createdBy"
    "corretor_studio_lead_document_request_items" }o--|| corretor_studio_lead_document_requests : "request"
    "corretor_studio_lead_document_request_items" }o--|o corretor_studio_lead_attachments : "attachment"
    "backoffice_coupons" |o--|| "BackofficeCouponDiscountType" : "enum:discountType"
    "backoffice_event_notifier_deliveries" |o--|| "BackofficeEventNotifierDeliveryStatus" : "enum:status"
    "backoffice_event_notifier_deliveries" }o--|o backoffice_event_notifier_configs : "config"
    "team_whatsapp_connections" |o--|| "WhatsAppStudioConnectionStatus" : "enum:status"
    "team_whatsapp_connections" |o--|| corretor_studio_teams : "team"
    "whatsapp_studio_conversations" }o--|| corretor_studio_teams : "team"
    "whatsapp_studio_conversations" }o--|| team_whatsapp_connections : "connection"
    "whatsapp_studio_conversations" }o--|o corretor_studio_leads : "lead"
    "whatsapp_studio_conversations" }o--|o corretor_studio_profiles : "sdr"
    "whatsapp_studio_conversations" }o--|o corretor_studio_profiles : "closer"
    "whatsapp_studio_conversations" }o--|o corretor_studio_profiles : "responsible"
    "whatsapp_studio_conversation_leads" }o--|| whatsapp_studio_conversations : "conversation"
    "whatsapp_studio_conversation_leads" }o--|| corretor_studio_leads : "lead"
    "whatsapp_studio_conversation_leads" }o--|| corretor_studio_teams : "team"
    "whatsapp_studio_messages" |o--|| "WhatsAppStudioMessageDirection" : "enum:direction"
    "whatsapp_studio_messages" |o--|| "WhatsAppStudioMessageType" : "enum:type"
    "whatsapp_studio_messages" |o--|o "WhatsAppStudioTranscriptionStatus" : "enum:transcriptionStatus"
    "whatsapp_studio_messages" |o--|| "WhatsAppStudioMessageStatus" : "enum:status"
    "whatsapp_studio_messages" }o--|| whatsapp_studio_conversations : "conversation"
    "whatsapp_studio_messages" }o--|| corretor_studio_teams : "team"
    "whatsapp_studio_messages" }o--|o corretor_studio_profiles : "sentBy"
    "whatsapp_studio_messages" }o--|o corretor_studio_profiles : "deletedBy"
    "whatsapp_studio_messages" |o--|o whatsapp_studio_messages : "quotedMessage"
    "studio_meet_rooms" |o--|| "StudioMeetRoomStatus" : "enum:status"
    "studio_meet_rooms" }o--|| corretor_studio_teams : "team"
    "studio_meet_rooms" }o--|o corretor_studio_leads : "lead"
    "studio_meet_rooms" }o--|| corretor_studio_profiles : "organizer"
    "studio_meet_moderation_logs" |o--|| "StudioMeetModerationAction" : "enum:action"
    "studio_meet_moderation_logs" }o--|| studio_meet_rooms : "room"
    "studio_meet_moderation_logs" }o--|| corretor_studio_profiles : "actor"
    "studio_meet_quality_samples" }o--|| studio_meet_rooms : "room"
    "dialer_license_seats" |o--|| "DialerLicenseSeatStatus" : "enum:status"
    "dialer_license_seats" }o--|| dialer_provider_accounts : "providerAccount"
    "dialer_license_seats" }o--|o corretor_studio_teams : "assignedTeam"
    "dialer_license_seats" }o--|o corretor_studio_profiles : "assignedProfile"
    "dialer_team_configs" |o--|| corretor_studio_teams : "team"
    "dialer_team_configs" }o--|| dialer_provider_accounts : "providerAccount"
    "dialer_radar_rule_sets" |o--|| corretor_studio_teams : "team"
    "dialer_radar_rule_sets" }o--|o corretor_studio_profiles : "updatedBy"
    "dialer_call_monitorings" }o--|| corretor_studio_teams : "team"
    "dialer_call_monitorings" }o--|o dialer_call_logs : "callLog"
    "dialer_call_monitorings" }o--|o corretor_studio_profiles : "evaluatedProfile"
    "dialer_call_monitorings" }o--|| corretor_studio_profiles : "evaluatorProfile"
    "dialer_audit_logs" }o--|o dialer_provider_accounts : "providerAccount"
    "dialer_audit_logs" }o--|o corretor_studio_teams : "team"
    "dialer_audit_logs" }o--|o corretor_studio_profiles : "actorProfile"
    "dialer_audit_logs" }o--|o corretor_studio_profiles : "targetProfile"
    "dialer_audit_logs" }o--|o dialer_license_seats : "seat"
    "dialer_call_logs" |o--|| "DialerCallDirection" : "enum:direction"
    "dialer_call_logs" }o--|| corretor_studio_teams : "team"
    "dialer_call_logs" }o--|o corretor_studio_leads : "lead"
    "dialer_call_logs" }o--|o corretor_studio_profiles : "profile"
    "dialer_daily_agent_snapshots" }o--|| corretor_studio_teams : "team"
    "dialer_daily_agent_snapshots" }o--|o corretor_studio_profiles : "profile"
```
