import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

// SOLO DESARROLLO: crea un cliente demo y 3 órdenes pendientes para tu provider.
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Log in as a provider first." },
      { status: 401 },
    );

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    include: {
      provider: { include: { offeredServices: { where: { isActive: true } } } },
    },
  });
  const provider = dbUser?.provider;

  if (!dbUser || dbUser.role !== "PROVIDER" || !provider) {
    return NextResponse.json(
      { error: "This account is not a provider." },
      { status: 403 },
    );
  }
  if (provider.offeredServices.length === 0) {
    return NextResponse.json(
      { error: "This provider has no active services." },
      { status: 400 },
    );
  }

  const client = await prisma.user.upsert({
    where: { email: "demo.client@takunex.test" },
    update: {},
    create: {
      supabaseAuthId: "demo-client-not-a-real-auth-user",
      email: "demo.client@takunex.test",
      firstName: "Marcelo",
      lastName: "Barragan",
      phoneNumber: "+523300000001",
      role: "HOMEOWNER",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
      homeowner: { create: {} },
    },
    include: { homeowner: true },
  });
  if (!client.homeowner) {
    return NextResponse.json(
      { error: "Demo client has no homeowner profile." },
      { status: 500 },
    );
  }

  const demos = [
    {
      price: 300,
      type: "CASH" as const,
      last4: null,
      description: "I have a problem with my electrical installations",
    },
    {
      price: 45,
      type: "CARD" as const,
      last4: "4242",
      description:
        "Detailed work request for electrical/plumbed troubleshooting",
    },
    {
      price: 120,
      type: "CARD" as const,
      last4: "0002",
      description:
        "Leaking pipe under the kitchen sink (this card will be declined)",
    },
  ];

  for (const [i, demo] of demos.entries()) {
    const service =
      provider.offeredServices[i % provider.offeredServices.length];

    const location = await prisma.location.create({
      data: {
        address: "Street Marcelo Barragan #125282 col La Paz",
        city: "Guadalajara",
        state: "Jalisco",
        latitude: 20.6736 + i * 0.004,
        longitude: -103.344 + i * 0.004,
      },
    });

    let methodId: string | null = null;
    if (demo.type === "CARD") {
      const method = await prisma.paymentMethod.create({
        data: {
          homeownerId: client.homeowner.id,
          type: "CARD",
          cardDetails: {
            create: {
              cardholderName: "Marcelo Barragan",
              last4Digits: demo.last4 ?? "0000",
              cardBrand: "VISA",
              expirationDate: "12/30",
              gatewayToken: `tok_demo_${demo.last4}`,
            },
          },
        },
      });
      methodId = method.id;
    }

    const order = await prisma.serviceOrder.create({
      data: {
        clientId: client.homeowner.id,
        providerId: provider.id,
        serviceId: service.id,
        locationId: location.id,
        status: "PENDING",
        scheduledDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        description: demo.description,
      },
    });

    await prisma.paymentTransaction.create({
      data: {
        orderId: order.id,
        paymentType: demo.type,
        methodUsedId: methodId,
        totalAmount: demo.price,
        commissionRate: 0.12,
        platformComission: 0,
        providerNetAmount: 0,
        status: "PENDING",
      },
    });
  }

  return NextResponse.json({ created: demos.length });
}
