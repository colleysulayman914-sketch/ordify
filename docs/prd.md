# Product Requirements Document

Paste your PRD below this line.

================================================================================
PRODUCT REQUIREMENTS DOCUMENT (PRD)
AI-Powered WhatsApp Commerce, Inventory, Payment and Delivery Management Platform
================================================================================

Document Owner : Sulayman Junior Colley
Mat Number     : 22316045
Document Type  : Product Requirements Document
Status         : Draft v1.0
Related Doc    : Final Year Project Proposal v1.0

--------------------------------------------------------------------------------
1. OVERVIEW
--------------------------------------------------------------------------------
Product Name:
AI-Powered WhatsApp Commerce Platform (working title)

One-Line Summary:
A conversational commerce platform that lets small and medium businesses sell
products, manage inventory, accept payments and coordinate deliveries entirely
through WhatsApp, powered by an AI agent that interprets customer messages and
a validated backend that executes all business operations.

Problem Statement:
Businesses using WhatsApp for sales currently rely on manual, error-prone
processes to confirm product availability, calculate totals, verify payments,
update inventory and coordinate deliveries. This leads to lost orders,
inaccurate stock levels, delayed payment verification, poor delivery
coordination and a high administrative burden as customer volume grows.

Solution Summary:
An AI conversational agent interprets natural-language WhatsApp messages and
converts them into structured requests. A NestJS backend independently
validates every AI-generated request against business rules before touching
the database, ensuring the AI never has direct write access to business data.
The platform provides customers with a full self-service shopping experience
inside WhatsApp, and gives businesses a web dashboard to manage products,
orders, inventory, payments, drivers and deliveries.

--------------------------------------------------------------------------------
2. GOALS AND SUCCESS METRICS
--------------------------------------------------------------------------------
Product Goals:
- Enable customers to discover, order, pay for and track products entirely
  within WhatsApp, with no separate app required.
- Automate the order-to-delivery lifecycle so businesses spend less manual
  effort per order.
- Guarantee inventory and payment consistency even under concurrent orders.
- Provide a human-in-the-loop safety net so the AI escalates when it cannot
  reliably handle a request.

Success Metrics (Targets):
AI / Conversational Layer
- Intent recognition accuracy:        >= 90%
- Entity extraction accuracy:         >= 90%
- Appropriate human hand-off rate:    >= 90%
Order Management
- Successful order creation rate:     >= 95%
- Duplicate order rate:               < 1%
- Inventory consistency:              100%
Payments
- Payment/order synchronization:      >= 99%
- Duplicate payment processing:       0 incidents
Delivery
- Delivery status accuracy:           >= 95%
- Customer delivery confirmation rate:>= 90%
Performance
- Average API response time:          < 2 seconds
- WhatsApp message processing time:   < 3 seconds

--------------------------------------------------------------------------------
3. TARGET USERS / PERSONAS
--------------------------------------------------------------------------------
1. Customer (Buyer)
    - Shops via WhatsApp using natural language.
    - Wants fast answers on availability/price, an easy cart, simple payment,
      and visibility into order and delivery status.

2. Business Owner
    - Runs a small/medium business selling via WhatsApp.
    - Needs a centralized dashboard to manage products, orders, inventory,
      payments, staff and drivers without manually reading every chat.

3. Staff
    - Operates under the business owner with restricted permissions.
    - Handles orders, customer conversations, and inventory updates.

4. Delivery Driver
    - Receives delivery assignments, updates delivery status, shares location,
      and confirms delivery completion.

--------------------------------------------------------------------------------
4. SCOPE
--------------------------------------------------------------------------------
4.1 IN SCOPE (MVP)

Customer-Facing (WhatsApp)
- Natural-language product search and availability checks.
- Conversational shopping cart (add/remove/update quantities in context).
- Checkout and order creation.
- Payment link generation and payment confirmation.
- Order status and delivery status inquiries.
- Delivery confirmation (Yes/No or OTP-based).
- Escalation to a human agent when the AI cannot resolve a request.

Business-Facing (Web Dashboard)
- Authentication and role-based access (Owner, Staff, Driver).
- Product and category management (create/edit/delete/disable).
- Inventory management, including low-stock alerts and stock history.
- Order management (view, search, filter, update status).
- Driver management and delivery assignment.
- Basic analytics (sales, orders, inventory, delivery).

Driver-Facing
- Driver authentication.
- View assigned deliveries and update delivery status.
- Basic GPS location sharing during active deliveries.
- Mark delivery outcomes (delivered / failed with reason).

Platform / System
- WhatsApp Business Platform (Cloud API) integration.
- AI agent with a constrained tool-calling architecture (no direct DB access).
- Backend validation layer for every AI-generated request.
- Platform SaaS billing: businesses pay a monthly subscription (Wave Checkout,
  default 999 GMD/month) before accessing commerce features (dashboard APIs
  and WhatsApp AI). No free trial.
- Payment provider integration (e.g., Wave Checkout) with webhook-based
  verification.
- Transactional inventory updates (reservation on checkout, release on
  payment expiry/failure).
- Notification system (customer, business, driver).
- Audit logging of key operations.

4.2 OUT OF SCOPE (MVP)
- Voice-based ordering.
- Multiple/alternate payment providers beyond the initial integration.
- Automated (algorithmic) driver dispatching.
- Advanced delivery route optimization.
- AI-based sales/inventory forecasting.
- Advanced fraud detection.
- Large-scale multilingual or Gambian-language conversational support.
- Customer loyalty programs, discount codes, promotional campaigns.
- Subscription-based ordering for customers (distinct from platform SaaS billing
  for businesses, which is in scope).
- Multi-vendor marketplace functionality.
  (These items are listed as candidate future enhancements.)

--------------------------------------------------------------------------------
5. USER STORIES / FUNCTIONAL REQUIREMENTS
--------------------------------------------------------------------------------

5.1 WhatsApp Integration
FR-1  The system shall receive and respond to incoming WhatsApp messages
via the WhatsApp Business Platform / Cloud API.
FR-2  The system shall identify customers by WhatsApp number and persist
conversation history.
FR-3  The system shall support text messages, interactive messages (where
available), and location sharing.
FR-4  The system shall send order, payment, and delivery notifications via
WhatsApp.

5.2 AI Conversational Agent
FR-5  As a customer, I can ask about product availability or price in
natural language and receive an accurate answer.
FR-6  The AI shall classify each message into a supported intent (e.g.
PRODUCT_SEARCH, ADD_TO_CART, CHECKOUT, ORDER_STATUS, DELIVERY_STATUS,
PAYMENT_STATUS, CANCEL_ORDER, CUSTOMER_SUPPORT, HUMAN_HANDOFF, etc.)
and extract relevant entities (product, quantity).
FR-7  The AI shall emit a structured request object; it shall never write
directly to the database.
FR-8  The backend shall independently validate every AI-generated request
(product existence, business ownership, active status, inventory
sufficiency, quantity validity, current price) before executing it.
FR-9  The system shall detect when a request requires human assistance
(e.g., damaged product, double charge, explicit request to speak to
someone) and hand off the conversation to staff, pausing automation
until staff releases it.

5.3 Product & Catalogue Management
FR-10 As a business owner/staff, I can create, edit, delete, or disable a
product, including name, description, category, price, SKU, images,
stock quantity, and minimum stock threshold.
FR-11 As a customer, I can search the catalogue conversationally.

5.4 Inventory Management
FR-12 The system shall maintain available, reserved, and sold inventory
counts per product, plus a full transaction history.
FR-13 The system shall temporarily reserve inventory at checkout and
release the reservation automatically if payment is not completed
within the session window.
FR-14 The system shall prevent customers from ordering quantities that
exceed currently available inventory.
FR-15 The system shall trigger low-stock alerts once stock falls below the
configured threshold.

5.5 Shopping Cart
FR-16 As a customer, I can add, remove, and adjust cart item quantities
using conversational language (e.g. "add two more", "remove the
bread"), with the AI resolving references using conversation context.
FR-17 As a customer, I can view or clear my cart at any time.

5.6 Order Management
FR-18 An order shall be created at checkout with items, subtotal, delivery
fee, total, payment status, order status, and delivery address.
FR-19 The order shall progress through a defined lifecycle: PENDING ->
AWAITING_PAYMENT -> PAID -> CONFIRMED -> PREPARING ->
READY_FOR_PICKUP -> OUT_FOR_DELIVERY -> DELIVERED -> COMPLETED, with
supporting states CANCELLED, REFUNDED, DISPUTED, FAILED.
FR-20 The system shall prevent duplicate order creation for the same
checkout event.

5.7 Payments
FR-21 The system shall create a payment session and send the customer a
payment link upon checkout.
FR-22 The system shall verify payment exclusively via provider webhook; a
customer message such as "I have paid" shall never be treated as
proof of payment.
FR-23 The system shall process webhooks idempotently to prevent duplicate
payment processing.
FR-24 On verified payment, the system shall atomically mark the order PAID
and decrement inventory within a single database transaction.
FR-25 The system shall handle and communicate failed or cancelled payments
to the customer.

5.8 Delivery Management
FR-26 The system shall create a delivery record once an order is ready,
including pickup/delivery location, assigned driver, and status.
FR-27 The delivery shall progress through: CREATED -> ASSIGNED -> ACCEPTED
-> PICKED_UP -> OUT_FOR_DELIVERY -> ARRIVED -> CUSTOMER_CONFIRMATION
-> DELIVERED, with supporting states CANCELLED, FAILED, DISPUTED.
FR-28 As a business owner, I can add, remove, activate/deactivate drivers
and assign deliveries.
FR-29 As a driver, I can view assigned deliveries and update their status
from a dedicated interface.
FR-30 The driver's device shall periodically transmit GPS coordinates
(approx. every 10-30 seconds) during an active delivery.
FR-31 The system shall require customer confirmation (Yes/No or OTP)
before marking a delivery as complete.
FR-32 As a driver, I can mark a delivery as failed and record a reason
(customer unavailable, incorrect address, refused, uncontactable,
other).
FR-33 As a customer, I can report a delivery dispute (e.g., "I didn't
receive my order"), which flags the order and notifies staff.

5.9 Notifications
FR-34 The system shall send automated notifications to customers,
businesses, and drivers at each relevant lifecycle event (order
created, payment status, driver assigned, delivery status, disputes,
low inventory, etc.).

5.10 Business Dashboard
FR-35 The dashboard shall show today's orders, today's revenue, pending
orders, active/completed deliveries, and low-stock products.
FR-36 Business users can view, search, filter, and update orders; view
payment and delivery status; and contact customers.
FR-37 Business users can view, search, and filter inventory, update stock,
and view inventory history and best-sellers.
FR-38 The system shall provide sales, product, order, and delivery
analytics (e.g., daily/weekly/monthly sales, average order value,
best/least-selling products, completed/cancelled/failed orders,
average delivery time, driver performance).

5.11 Authentication & Authorization
FR-39 The system shall implement secure authentication and role-based
access control for three roles: OWNER (full access), STAFF
(operational access to orders/customers/inventory), and DRIVER
(access limited to assigned deliveries).

5.12 Audit Logging
FR-40 The system shall record an audit entry (actor, action, entity,
entity ID, timestamp, metadata) for key operations: order creation,
payment confirmation, inventory changes, cancellations, driver
assignment, delivery status changes, and delivery confirmation.

--------------------------------------------------------------------------------
6. NON-FUNCTIONAL REQUIREMENTS
--------------------------------------------------------------------------------
Performance
- Normal API requests shall respond within ~2 seconds under normal load.
- WhatsApp message processing shall complete within ~3 seconds.
- The system shall support concurrent order requests without data loss.

Reliability
- The system shall gracefully handle external API failures and retry
  appropriate webhook operations.
- Database transactions shall maintain consistency for payment and
  inventory operations, particularly under concurrent purchase attempts.
- Duplicate order and duplicate payment processing shall be prevented.

Security
- All traffic shall use HTTPS.
- API credentials and payment credentials shall never be exposed to
  clients.
- Incoming webhook requests shall be validated/verified.
- All incoming data shall be validated; business data access shall be
  restricted according to role and business ownership.

--------------------------------------------------------------------------------
7. SYSTEM ARCHITECTURE (SUMMARY)
--------------------------------------------------------------------------------
Layers:
Customer Layer   -> WhatsApp
AI Layer         -> Conversational agent (structured outputs / tool calling)
Business Logic   -> NestJS backend (validates all AI-generated requests)
Data Layer       -> PostgreSQL (via Prisma ORM)
Management Layer -> Next.js web dashboard (Owner/Staff/Driver views)
Delivery Layer   -> Driver interface + GPS location updates

High-level flow:
Customer -> WhatsApp -> AI Agent -> Structured Request -> NestJS Validation
-> Business Rules -> Database Transaction -> Business/Driver -> Customer

Core Principle:
The AI interprets intent; it never has direct write access to business
data. Every AI-generated action passes through backend validation before
any state change occurs.

Technology Stack:
Backend:     NestJS / TypeScript
Database:    PostgreSQL
ORM:         Prisma
Frontend:    Next.js / TypeScript
AI:          LLM API with structured outputs/function calling, behind an
internal AIService abstraction (provider-agnostic)
Caching/RT:  Redis (conversation state, cart state, reservations, rate
limiting, background jobs, delivery-location cache)
Deployment:  Railway (NestJS, PostgreSQL, Redis)
Primary channel: WhatsApp Business Platform

Core Data Entities:
Users, Businesses, Customers, Products, Categories, Inventory,
InventoryTransactions, Carts, CartItems, Orders, OrderItems, Payments,
Deliveries, Drivers, DriverLocations, DeliveryConfirmations, Conversations,
Messages, Notifications, AuditLogs

--------------------------------------------------------------------------------
8. AI TOOL ARCHITECTURE
--------------------------------------------------------------------------------
The AI agent operates through a constrained set of callable tools rather than
free-form database access:

searchProducts()
getProductDetails()
checkInventory()
getCart()
addToCart()
removeFromCart()
updateCartQuantity()
createOrder()
getOrderStatus()
getDeliveryStatus()
cancelOrder()
requestHumanSupport()

Every tool call is validated by the backend against business rules (product
ownership, active status, inventory availability, pricing) before any
database write occurs.

--------------------------------------------------------------------------------
9. ERROR HANDLING (REPRESENTATIVE CASES)
--------------------------------------------------------------------------------
Out of stock       -> Inform customer of available quantity, offer partial
order.
Payment failure     -> Inform customer the order is not confirmed; prompt
retry.
Product not found   -> Offer to show similar products.
Delivery failure     -> Inform customer; notify internal team.
AI uncertainty       -> Offer hand-off to a human team member.

--------------------------------------------------------------------------------
10. RELEASE PLAN / MILESTONES
--------------------------------------------------------------------------------
Phase 1 - Requirements Analysis
Phase 2 - System & Database Design
Phase 3 - Core Backend (Auth, Users, Businesses, Products, Categories,
Inventory, Orders)
Phase 4 - AI & WhatsApp Integration (webhook, conversation management, AI
service, structured outputs, AI tools, human hand-off)
Phase 5 - Payment Integration (session, link, webhook, verification,
idempotency)
Phase 6 - Delivery (creation, driver management, driver dashboard, status,
GPS updates, customer confirmation)
Phase 7 - Business Dashboard (orders, inventory, analytics, driver view)
Phase 8 - Testing & Deployment (unit, integration, end-to-end, security,
performance)
Phase 9 - Evaluation & Documentation

--------------------------------------------------------------------------------
11. TESTING STRATEGY
--------------------------------------------------------------------------------
- Unit testing of individual backend services.
- Integration testing (NestJS<->PostgreSQL, NestJS<->WhatsApp API,
  NestJS<->Payment Provider, NestJS<->AI Service).
- End-to-end testing of the full commerce workflow (message -> search ->
  cart -> checkout -> payment -> inventory -> delivery -> confirmation).
- Concurrency testing to verify inventory accuracy under simultaneous
  orders for limited stock.
- Security testing (unauthorized access, role violations, invalid
  requests/webhooks, credential exposure).

--------------------------------------------------------------------------------
12. RISKS & OPEN QUESTIONS
--------------------------------------------------------------------------------
- Final choice of payment provider (initial target: Wave Checkout) and
  dependency on its webhook reliability.
- LLM provider selection and cost/latency trade-offs for structured output
  generation.
- Extent of GPS tracking accuracy achievable within MVP timeframe.
- Handling of ambiguous conversational references in the shopping cart
  (context resolution edge cases).
- Final REST API structure may evolve during implementation.

--------------------------------------------------------------------------------
13. SUCCESS CRITERIA (PROJECT-LEVEL)
--------------------------------------------------------------------------------
The product will be considered successful if the prototype reliably
demonstrates the full lifecycle (WhatsApp -> AI understanding -> product
search -> cart -> order -> payment -> inventory -> delivery -> customer
confirmation -> completion) while proving that:
- The AI cannot directly modify business data.
- All AI-driven actions pass backend validation.
- Inventory remains consistent under concurrent load.
- Payments are independently verified via webhook, with no duplicates.
- Role-based access prevents unauthorized actions.
- Delivery status is trackable and customers can confirm or dispute
  delivery.

================================================================================
END OF DOCUMENT
================================================================================
