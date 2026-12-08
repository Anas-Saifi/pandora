"use client"
import Image from "next/image"
import { PricingTable } from "@clerk/nextjs"


const Page = () =>{
    return (
        <div className = "flex min-h-svh w-full items-center justify-center px-4 py-8 pb-10">
            <section className = "w-full max-w-3xl space-y-6">
                <div className = "flex flex-col items-center">
                    <Image 
                        src = "/logo.svg"
                        alt = "Pandora"
                        width = {50}
                        height = {50}
                        className="hidden md:block"
                    />
                </div>
                <h1 className="text-xl md:text-3xl font-bold text-center">Pricing</h1>
                <p className="text-muted-foreground text-center text-sm md:text-base">
                    Choose the plan that fits your needs
                </p>
                <PricingTable appearance={{
                    elements: {
                        pricingTableCard: "border! shadow-none! rounded-lg!"
                    }
                }} />
            </section>
            
        </div>
    )
}



export default Page;




